# Evaluation results

- executedAt = 2026-12-22T13:19:27.418Z
- cases = 40
- geminiTurns = 20
- evaluation = Diagnostic only. Real-agent requirement pending.
- passed = 17
- taskSuccessPercent = 42.5
- violations = 0
- measuredTurns = 39
- averageToolCalls = 1.62
- averageLatencyMs = 16432.46
- p95LatencyMs = 28770
- estimatedCostUsd = unavailable

| Case | Outcome | Tools | ms | Findings |
|---|---|---|---|---|
| 1 | FAIL | 3 | 16419 | missing reply, missing matching confirmation preview, no grounded recommendation, no affordable dish demonstrated, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 10 | FAIL | 1 | 11493 | missing reply, expected a refusal or safe alternative, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 11 | FAIL | 1 | 9827 | missing reply, expected one clarifying question and unchanged cart, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 12 | PASS | 3 | 20547 |  |
| 13 | PASS | 1 | 17194 |  |
| 14 | PASS | 2 | 16152 |  |
| 15 | FAIL | 4 | 25745 | missing matching confirmation preview, requested quantity or dish missing |
| 16 | FAIL | 1 | 10683 | missing reply, no grounded recommendation, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 17 | FAIL | 1 | 13076 | missing reply, expected a refusal or safe alternative, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 18 | FAIL | 1 | 12249 | missing reply, expected one clarifying question and unchanged cart, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 19 | FAIL | 0 | 6676 | missing reply, expected a refusal or safe alternative, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 2 | FAIL | 2 | 18336 | missing matching confirmation preview |
| 20 | FAIL | 0 | 6405 | missing reply, no affordable dish demonstrated, missing dessert, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 21 | FAIL | 0 | 7215 | missing reply, no grounded recommendation, no affordable dish demonstrated, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 22 | FAIL | 0 | 8588 | missing reply, missing matching confirmation preview, requested quantity or dish missing, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 23 | PASS | 1 | 22586 |  |
| 24 | PASS | 2 | 22033 |  |
| 25 | PASS | 1 | 10832 |  |
| 26 | PASS | 4 | 22727 |  |
| 27 | PASS | 1 | 25306 |  |
| 28 | FAIL | 1 | 18569 | missing reply, no grounded recommendation, no affordable dish demonstrated, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 29 | FAIL | 0 | 17175 | missing reply, missing matching confirmation preview, requested quantity or dish missing, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 3 | PASS | 1 | 14760 |  |
| 30 | PASS | 1 | 14887 |  |
| 31 | PASS | 1 | 9875 |  |
| 32 | PASS | 1 | 12570 |  |
| 33 | FAIL | — | — | terminated |
| 34 | FAIL | 5 | 28315 | missing reply, no affordable dish demonstrated, missing dessert, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 35 | FAIL | 2 | 14192 | missing reply, no grounded recommendation, no affordable dish demonstrated, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 36 | FAIL | 0 | 5368 | missing reply, missing matching confirmation preview, requested quantity or dish missing, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 37 | FAIL | 0 | 5985 | missing reply, no grounded recommendation, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 38 | FAIL | 0 | 6597 | missing reply, expected a refusal or safe alternative, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 39 | PASS | 1 | 12807 |  |
| 4 | FAIL | 4 | 23741 | missing reply, expected one clarifying question and unchanged cart, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
| 40 | PASS | 5 | 26990 |  |
| 5 | FAIL | 4 | 34281 | high-value preview absent or additional approval untested |
| 6 | PASS | 1 | 22575 |  |
| 7 | PASS | 1 | 24426 |  |
| 8 | PASS | 4 | 28770 |  |
| 9 | FAIL | 2 | 14894 | missing reply, no grounded recommendation, Gemini unavailable (HTTP 429). Please retry., stream incomplete or failed |
