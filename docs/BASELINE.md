# Phase 0 baseline

2026-12-24 | babac77 | Windows PowerShell | Node v26.15.0 | npm 11.11.1

Run each command from its package directory. Installs also used --no-audit --no-fund.

| Package | Command | Result |
|---|---|---|
| backend | npm ci | PASS, 141 packages. No test script exists yet. |
| frontend | npm ci | FAIL ERESOLVE, Vite 8.4.2 and @vitejs/plugin-react-swc 3.11.0 peer conflict |
| mobile | npm ci | FAIL EUSAGE, missing lock entries including @testing-library/dom 10.4.2 |
| frontend | npm ci --legacy-peer-deps | PASS, 361 packages |
| mobile | npm ci --legacy-peer-deps | PASS, 667 packages |
| frontend | npm run build | PASS, 612.97 kB JS chunk. Warnings about chunk size, __dirname and deprecated esbuild option. |
| frontend | npm run lint | FAIL, exit 1, 34 errors and 8 warnings. Includes explicit any and require imports. |
| mobile | node_modules/.bin/tsc.cmd --noEmit | PASS, exit 0 |

The first check attempts lacked tools after the failed installs. Results above use the successful retries. Legacy peer resolution bypasses peer checks. No dependency files or application code were changed. No server, database or production checks were run.

## Web lint details

```text
src\components\Navbar.tsx
  19:25  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\components\ui\badge.tsx
  29:17  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

src\components\ui\button.tsx
  65:18  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

src\components\ui\command.tsx
  24:11  error  An interface declaring no members is equivalent to its supertype  @typescript-eslint/no-empty-object-type

src\components\ui\form.tsx
  129:10  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

src\components\ui\navigation-menu.tsx
  111:3  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

src\components\ui\sidebar.tsx
  636:3  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

src\components\ui\sonner.tsx
  27:19  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

src\components\ui\textarea.tsx
  5:18  error  An interface declaring no members is equivalent to its supertype  @typescript-eslint/no-empty-object-type

src\components\ui\toggle.tsx
  37:18  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

src\pages\AdminDashboard.tsx
  59:46  error    Unexpected any. Specify a different type                                                                           @typescript-eslint/no-explicit-any
  73:6   warning  React Hook useEffect has a missing dependency: 'fetchAnalytics'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
  89:21  error    Unexpected any. Specify a different type                                                                           @typescript-eslint/no-explicit-any

src\pages\AdminLogin.tsx
  52:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\EventDetails.tsx
  604:38  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  648:54  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  724:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\Events.tsx
   19:40  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
   36:50  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  328:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\Login.tsx
   94:39  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  101:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\OrganizerDashboard.tsx
   27:54  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
   28:40  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
   29:52  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
   53:46  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  126:50  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  130:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  194:50  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  198:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  231:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  240:32  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  255:40  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  753:65  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  794:63  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\Profile.tsx
  14:36  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  15:60  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\Register.tsx
  150:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\Settings.tsx
  13:36  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
  80:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

src\pages\StudentDashboard.tsx
  19:60  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any

tailwind.config.ts
  95:13  error  A `require()` style import is forbidden  @typescript-eslint/no-require-imports

✖ 42 problems (34 errors, 8 warnings)
```
