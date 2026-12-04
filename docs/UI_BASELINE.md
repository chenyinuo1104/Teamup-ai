# teamup confirmed UI baseline

Preserve these accepted changes during later UI edits unless the user explicitly revises them. Small follow-up requests are incremental changes to this baseline.

## Confirmed presentation

- All page toolbars and headings use whitespace; profile identity cards never overlap page headings.
- Home keeps the green entry panel at its existing layout size. Both entry cards stay white and scale uniformly to 90%, leaving more space around and between them.
- Home and ordinary team browsing use two columns. AI recommendations use a stable single column of compact cards.
- Team cards use larger, bold competition names (15px, weight 750), secondary team names, visible vacancy counts and roles. Decorative category emblems are removed.
- Shared recruitment tiles have no role icons. Role and remaining headcount share the first row; skills occupy a compact second row.
- Expanded team introductions have 2px top padding and no top paragraph margin.
- Match scores are compact horizontal information bars. Match dimensions and recommendation evidence share one analysis disclosure, with four dimension tiles, grouped facts and a separate confirmation note.
- Disclosure headings toggle repeatedly. Expanded bodies also provide an explicit bottom collapse button. Role requirements and match analysis have independent state.
- Project details use a competition banner, project brief, four fact tiles and a collaboration row.
- Profile editing retains separate basic-information, skills and preferences sections. Project forms retain project-information and collaboration sections.
- Navigation, controls, cards, fields, status states and dialogs use the shared commercial.css design system.
- Preserve all P0 permissions, field names, service calls, role capacity rules and existing user actions. Do not add backend requirements while polishing UI.

- Guest login prompts keep the message, icon and login action inside one spaced card; the action must never sit against or overlap the card edge.

## Regression checks completed 2026-12-02

Checked the static production build in the browser with mock data:

- Nine routes: home, team square, team detail, create, my teams, profile, talent detail, messages, authentication.
- No page horizontal overflow, clipped headings/buttons, out-of-bounds text blocks or heading/content overlap in the inspected states.
- Fourteen ordinary disclosures: opened, closed from headings, reopened, closed from bottom controls.
- Four AI analyses: four dimension tiles per card, grouped evidence, horizontal score bar, single-column result list, bottom collapse.
- Create wizard: all five steps through confirmation, including requirement analysis and editable positions. No test team was published.
- Profile editor: unchanged values saved successfully. Team management: added then removed an unsaved position; switched to candidate cards.
- Application, invitation and request-confirmation dialogs: inspected layout and closed/cancelled without sending or accepting anything.
- Authentication: switched registration and login tabs without creating an account.

These checks cover inspected demo states; run affected browser checks again after subsequent component changes. Confirm existing accepted styles as well as the newest change.
