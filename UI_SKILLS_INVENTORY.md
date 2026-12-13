# Lirune Reader — UI/UX Skills Inventory

**Inventory Date:** 2026-12-13  
**Global Antigravity Skill Root:** `C:\Users\vasanth\.gemini\config\skills\`  
**Project-Local Skill Root:** `C:\lirune\.agents\skills\`

---

## Installed & Verified UI/UX & Engineering Skills

| Skill | Source Repository & License | Install Scope | Key Capabilities & Verification | Telemetry / Account Req |
|---|---|---|---|---|
| **Impeccable (`impeccable` `4.13.8`)** | `pbakaus/impeccable` (`Apache-2.0`) | Global (`skills\impeccable`) | Interface critique, visual hierarchy, spacing, craft floor, desktop/native review | None; offline local references + scripts |
| **UI/UX Pro Max (`ui-ux-pro-max`)** | `nextlevelbuilder/ui-ux-pro-max-skill` (`MIT`) | Global (`skills\ui-ux-pro-max`) | Searchable CSV knowledge base (`search.py --design-system` verified cleanly via Python 3) | None; offline stdlib Python 3 |
| **Vercel Web Design Guidelines (`web-design-guidelines` `1.1.0`)** | `vercel-labs/agent-skills` | Global (`skills\web-design-guidelines`) | Web/renderer accessibility, focus, forms, typography, and responsive audit rules (`references/command.md` pinned SHA-256) | None; fully bundled offline |
| **Vercel React Native Skills (`vercel-react-native-skills` `1.0.0`)** | `vercel-labs/agent-skills` (`MIT`) | Global (`skills\vercel-react-native-skills`) | React Native & Expo UI performance, scroll, lists, animations, native patterns | None; offline |
| **Antigravity Kit Mobile Design (`mobile-design`)** | `vudovn/antigravity-kit` (`MIT`) | Global (`skills\mobile-design`) | React Native safe areas, touch targets, navigation, Android platform patterns (`platform-android.md`, `mobile_audit.py`) | None; offline |
| **Accessibility (`accessibility`)** | `addyosmani/web-quality-skills` (`MIT`) | Global (`skills\accessibility`) | WCAG 2.2 AA contrast, keyboard navigation, semantics, ARIA checks | None; offline |
| **Web Quality Audit (`web-quality-audit`)** | `addyosmani/web-quality-skills` (`MIT`) | Global (`skills\web-quality-audit`) | Full performance, accessibility, and best-practices audit workflows | None; offline |
| **Stitch Extract Design (`stitch-extract-design-md`)** | `google-labs-code/stitch-skills` (`Apache-2.0`) | Global (`skills\stitch-extract-design-md`) | Reverse-engineer code tokens/styles into `DESIGN.md` locally without Stitch MCP OAuth | Local `Read/Write` works standalone; live Stitch MCP generation (`react-native`, `generate-design`) skipped because Stitch MCP OAuth is unavailable |
| **Chrome DevTools (`chrome-devtools`, `a11y-debugging`)** | `chrome-devtools-plugin` (installed plugin) | Global Plugin | Real browser inspection, Lighthouse accessibility, DOM/focus/contrast scripts | None |
| **Ponytail (`ponytail`, `-audit`, `-review`, `-debt`)** | `ponytail` (`ultra`) | Global + Repo rule | Minimal diffs, dead-code/debt discipline | None |
| **Engineering Audit Skills** | Pre-installed repo `.agents\skills\` | Repo-local | `acquire-codebase-knowledge`, `poka-yoke`, `quality-playbook`, `security-review`, `test-gap-audit`, `threat-model-analyst` | None |

---

## Duplicate Prevention Decisions
- Excluded `vudovn/antigravity-kit`'s copy of `web-design-guidelines` to prevent duplication with official `vercel-labs/agent-skills/skills/web-design-guidelines`.
- Excluded Stitch cloud-only skills (`generate-design`, `upload-to-stitch`, `stitch::react-native`) because no `stitch:` MCP server or OAuth session is connected.
