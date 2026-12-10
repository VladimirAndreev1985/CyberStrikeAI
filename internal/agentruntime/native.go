package agentruntime

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"
	"sync"
)

type nativeBridgeKey struct{}
type nativeBridge func(context.Context, ToolCall, ToolExecutor) (ToolResult, error)

// ExecuteNative сохраняет одно согласование на хосте и одну запись о выполнении
// для каждого вызова встроенного инструмента Pi. Все операции ввода-вывода
func ExecuteNative(ctx context.Context, call ToolCall, operation ToolExecutor) (ToolResult, error) {
	bridge, _ := ctx.Value(nativeBridgeKey{}).(nativeBridge)
	if bridge == nil {
		return ToolResult{}, errors.New("native operation bridge unavailable")
	}
	return bridge(ctx, call, operation)
}

type nativeOperationReceipt struct {
	arguments string
	result    ToolResult
	err       error
}
type nativeJob struct {
	receipts      map[string]nativeOperationReceipt
	mu            sync.Mutex
	call          ToolCall
	execute       ToolExecutor
	done          chan ToolResult
	lastExecution string
	count         int
}

func (j *nativeJob) operate(ctx context.Context, op ToolCall, workingDir string) (ToolResult, error) {
	j.mu.Lock()
	defer j.mu.Unlock()
	raw, _ := json.Marshal(op.Arguments)
	if j.receipts == nil {
		j.receipts = map[string]nativeOperationReceipt{}
	}
	if prior, ok := j.receipts[op.ID]; ok {
		if prior.arguments != string(raw) {
			return ToolResult{}, errors.New("native operation ID reused with different arguments")
		}
		return prior.result, prior.err
	}
	j.count++
	if j.count > 10000 {
		return ToolResult{}, errors.New("native operation count exceeded")
	}
	op.Name = j.call.Name
	op.Native = false
	// проходят в рамках этого вызова. SDK может выполнять stat, чтение и запись,
	// но не может расширять область путей или подменять согласованную команду оболочки.
	if j.call.Name == "execute" {
		if op.Arguments["command"] != j.call.Arguments["command"] {
			return ToolResult{}, errors.New("native command differs from approved command")
		}
		if approvedCwd, _ := j.call.Arguments["cwd"].(string); approvedCwd != "" {
			if !filepath.IsAbs(approvedCwd) {
				approvedCwd = filepath.Join(workingDir, approvedCwd)
			}
			actualCwd, _ := op.Arguments["cwd"].(string)
			if actualCwd != "" && filepath.Clean(actualCwd) != filepath.Clean(approvedCwd) {
				return ToolResult{}, errors.New("native working directory differs from approved working directory")
			}
		}
	}
	if j.call.Name != "execute" {
		approved, _ := j.call.Arguments["path"].(string)
		if approved == "" {
			approved = workingDir
		}
		if !filepath.IsAbs(approved) {
			approved = filepath.Join(workingDir, approved)
		}
		actual, _ := op.Arguments["path"].(string)
		if actual == "" {
			actual = workingDir
		}
		if !filepath.IsAbs(actual) {
			actual = filepath.Join(workingDir, actual)
		}
		allowed := filepath.Clean(actual) == filepath.Clean(approved)
		if j.call.Name == "ls" || j.call.Name == "glob" || j.call.Name == "grep" {
			relative, err := filepath.Rel(approved, actual)
			allowed = err == nil && relative != ".." && !strings.HasPrefix(relative, ".."+string(filepath.Separator))
		}
		if !allowed {
			return ToolResult{}, errors.New("native operation path differs from approved path")
		}
	}
	result, e := j.execute(ctx, op)
	if result.ExecutionID != "" {
		j.lastExecution = result.ExecutionID
	}
	j.receipts[op.ID] = nativeOperationReceipt{arguments: string(raw), result: result, err: e}
	return result, e
}
