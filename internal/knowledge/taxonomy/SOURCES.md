# Offline taxonomy sources

The JSON files contain 1,951 classification records. The pack retains the
ARTEX `baarai/main` snapshot at `e5c7bfcbdd893db26c08f0b004e0169b4ab6ca85`
(2026-11-24), the published OWASP v4.2 guide and earlier local labels.

- `wstg.json` contains 134 entries from the [2026-12-08 OWASP working checklist](https://github.com/OWASP/wstg/blob/e1dbbccd161ead0156036e5c531c5a5a0c713c24/checklists/checklist.json), 97 version-qualified [v4.2 entries](https://wstg.owasp.org/v4.2/) and 58 historical unversioned entries. The working checklist supplies identifiers, titles and categories. OWASP Foundation copyright. The adapted pack is distributed under [CC BY-SA 4.0](licenses/WSTG-LICENSE.txt).
- `cwe.json` contains 956 [MITRE CWE research-view weaknesses](https://cwe.mitre.org/data/downloads). Copyright © 2006–2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation. [License notice](licenses/CWE-TERMS.txt) · [CWE Terms of Use](https://cwe.mitre.org/about/termsofuse.html)
- `attack.json` contains 706 [MITRE ATT&CK® Enterprise](https://attack.mitre.org/techniques/enterprise/) techniques and sub-techniques. © 2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation. [License](licenses/ATTACK-LICENSE.txt) · [MITRE ATT&CK® Terms of Use](https://attack.mitre.org/resources/terms-of-use/)

## Looking up WSTG references

A bare ID from an existing report keeps its original local title and summary.
The local prefix `WSTG-20261208-` addresses any of the 134 entries in the
December working checklist. For the 34 IDs whose titles differ, an exact
search for the bare ID returns the previous label first and the dated label
second when the result limit permits. For example, `WSTG-CONF-07` keeps
“HTTP Strict Transport Security” and `WSTG-20261208-CONF-07` identifies
“File Permissions”. The other 24 historical bare IDs are absent from this
edition. A keyword search prefers current entries and falls back to historical
labels when it finds no current match.

The `WSTG-v42-` prefix continues to address the published guide.
`WSTG-v42-INPV-13` identifies Format String Injection in that edition.
