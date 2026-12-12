// Некоторые шлюзы Chat Completions присылают [DONE] без finish_reason. Pi
// считает обрыв потока ошибкой. Сохраняем эту проверку и обрабатываем только явный
// маркер завершения после текста. Для вызовов инструментов, отказов и ошибок провайдера
// сохраняем исходный признак завершения или ошибки.
const MAX_EVENT_CHARS = 1024 * 1024;

export function withOpenAITextStreamCompatibility(upstream: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await upstream(input, init);
    if (!response.ok || !response.body ||
        response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "text/event-stream") {
      return response;
    }

    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    let buffer = "";
    let scan = 0;
    let frame = "";
    let data: string[] = [];
    let event = "";
    let passthrough = false;
    let hasText = false;
    let hasFinish = false;
    let unsafe = false;
    let done = false;
    let responseId: string | undefined;

    const terminal = (): string => {
      const value = data.join("\n");
      if (!value) return "";
      if (event && event !== "message") unsafe = true;
      if (value === "[DONE]") {
        const repair = !done && !unsafe && !hasFinish && hasText;
        done = true;
        if (!repair) return "";
        hasFinish = true;
        return "data: " + JSON.stringify({
          id: responseId,
          object: "chat.completion.chunk",
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          _cyberstrike_compat: "done_without_finish_reason",
        }) + "\n\n";
      }
      try {
        const chunk = JSON.parse(value);
        if (!chunk || typeof chunk !== "object" || chunk.error || !Array.isArray(chunk.choices)) {
          unsafe = true;
          return "";
        }
        if (typeof chunk.id === "string") responseId ??= chunk.id;
        // Pi использует первый вариант ответа. При нескольких вариантах нельзя предполагать успех.
        if (chunk.choices.length > 1) unsafe = true;
        const choice = chunk.choices[0];
        if (!choice) return ""; // Последнее событие содержит только статистику использования.
        if (choice.index !== 0) unsafe = true;
        // Собственные причины завершения провайдера могут сообщать об усечении или фильтрации
        // даже без поля finish_reason OpenAI. Сохраняем их значение.
        if (choice.error || choice.native_finish_reason != null) unsafe = true;
        if (choice.finish_reason) hasFinish = true;
        const delta = choice.delta;
        if (!delta || typeof delta !== "object" || choice.message) unsafe = true;
        if (delta?.tool_calls != null || delta?.function_call != null || delta?.refusal) unsafe = true;
        if (delta?.content != null && typeof delta.content !== "string") unsafe = true;
        if (typeof delta?.content === "string" && delta.content.trim()) hasText = true;
      } catch {
        unsafe = true; // Обработку некорректных событий оставляем стандартному механизму SDK.
      }
      return "";
    };

    const transform = new TransformStream<Uint8Array, Uint8Array>({
      transform(bytes, controller) {
        if (passthrough) { controller.enqueue(encoder.encode(decoder.decode(bytes, { stream: true }))); return; }
        buffer += decoder.decode(bytes, { stream: true });
        while (scan < buffer.length) {
          const char = buffer[scan];
          if (char !== "\r" && char !== "\n") { scan++; continue; }
          // Символы CR и LF могут прийти в разных частях потока.
          if (char === "\r" && scan + 1 === buffer.length) break;
          const end = scan + (char === "\r" && buffer[scan + 1] === "\n" ? 2 : 1);
          const line = buffer.slice(0, scan);
          frame += buffer.slice(0, end);
          buffer = buffer.slice(end);
          scan = 0;
          if (frame.length > MAX_EVENT_CHARS) break;
          if (!line) {
            controller.enqueue(encoder.encode(terminal() + frame));
            frame = "";
            data = [];
            event = "";
          } else {
            const colon = line.indexOf(":");
            const field = colon < 0 ? line : line.slice(0, colon);
            let value = colon < 0 ? "" : line.slice(colon + 1);
            if (value.startsWith(" ")) value = value.slice(1);
            if (field === "data") data.push(value);
            if (field === "event") event = value;
          }
        }
        if (frame.length + buffer.length > MAX_EVENT_CHARS) {
          // Ограничиваем объём буфера совместимости, сохраняя корректные ответы SDK.
          // После слишком большого события снова действует исходная строгая проверка.
          controller.enqueue(encoder.encode(frame + buffer));
          passthrough = true;
          frame = buffer = "";
          data = [];
        }
      },
      flush(controller) {
        buffer += decoder.decode();
        // Завершающий CR сам по себе завершает строку. Событие передаётся только после
        // второй, пустой строки. Одного конца строки с данными для этого недостаточно.
        if (!passthrough && buffer === "\r") {
          controller.enqueue(encoder.encode(terminal() + frame + buffer));
          return;
        }
        // Конец потока, включая незавершённое событие SSE, не считается подтверждением завершения ответа.
        const tail = frame + buffer;
        if (tail) controller.enqueue(encoder.encode(tail));
      },
    });
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    return new Response(response.body.pipeThrough(transform), {
      status: response.status, statusText: response.statusText, headers,
    });
  };
}
