"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  command,
  loadScreen,
  loadTalents,
  configureService,
} from "./services/service";
import {
  IS_PRODUCTION_BUILD,
  SERVICE_MODE_STORAGE_KEY,
  defaultServiceMode,
  readStoredServiceConfig,
  resolveServiceMode,
  type ServiceMode,
} from "./services/mode";
import {
  readPositionsFromForm,
  validatePositionCapacity,
} from "./services/position-capacity";
import { canRecruit, todayInShanghai } from "./services/recruitment";
import { analysisIsDemo } from "./services/analysis";
import {
  invitationBlock,
  invitationBlockMessage,
  invitableTeams,
  openPositions,
  teamRemainingSlots,
  type InvitationBlock,
} from "./services/invitation";
import type {
  Screen,
  Team,
  Profile,
  Draft,
  MessageTab,
  RequestStatus,
  TeamRequest,
  Position,
  Person,
} from "./types";
import {
  categories,
  roles,
  goals,
  Field,
  FormSection,
  Select,
  Title,
  Empty,
  LoginRequired,
  TeamCard,
  PositionCard,
  ProfileView,
  PositionEditor,
  Icon,
  AvatarGroup,
  MemberAvatar,
  AIInsight,
  TalentCard,
  StepProgress,
  MessageCard,
  BottomNavigation,
  Disclosure,
} from "./components";
const fresh = (id = ""): Draft => ({
  competitionName: "",
  category: categories[0],
  name: "",
  intro: "",
  idea: "",
  target: 4,
  goal: goals[0],
  hours: 10,
  collaboration: "线上协作",
  deadline: "2027-06-30",
  members: [{ userId: id, role: "产品设计" }],
  positions: [],
});
const tabs: [MessageTab, string][] = [
  ["applications", "收到的加入申请"],
  ["invitations", "收到的组队邀请"],
  ["sentapps", "发出的加入申请"],
  ["sentinvites", "发出的组队邀请"],
];
function navigate(path: string) {
  window.location.hash = path;
}
/**
 * Login may return only to a local team detail page. Reject absolute URLs,
 * protocol-relative paths, backslashes and any non-detail route so the hash
 * cannot be used as an open redirect or a login-loop target.
 */
function safeTeamReturnPath(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (url.search || url.hash) return null;
    if (!/^\/teams\/[A-Za-z0-9_-]+$/.test(url.pathname)) return null;
    return url.pathname;
  } catch {
    return null;
  }
}

// ── Hydration-safe service mode store ────────────────────────────────────
// localStorage is a browser-only external store. useSyncExternalStore gives
// every client the same server snapshot on first render, then swaps in the
// resolved value after hydration — no mismatch, no suppressHydrationWarning.
//
// Both snapshots come from ./services/mode, which pins a production build to
// "supabase" and only lets development read the stored preference. That makes
// the first client render identical to the server render in every environment.
const DEFAULT_MODE = defaultServiceMode();

const modeListeners = new Set<() => void>();
function subscribeMode(listener: () => void) {
  modeListeners.add(listener);
  return () => modeListeners.delete(listener);
}
function readStoredMode(): ServiceMode {
  try {
    return resolveServiceMode(localStorage.getItem(SERVICE_MODE_STORAGE_KEY));
  } catch {
    // storage unavailable — the build-time default still applies
    return DEFAULT_MODE;
  }
}
function getModeServerSnapshot(): ServiceMode {
  return DEFAULT_MODE;
}
function setStoredMode(next: ServiceMode) {
  // The switcher is only rendered outside a production build; this guard keeps
  // demo data unreachable even if that ever changes.
  if (IS_PRODUCTION_BUILD) return;
  try {
    localStorage.setItem(
      SERVICE_MODE_STORAGE_KEY,
      JSON.stringify({ mode: next }),
    );
  } catch {
    // storage disabled — value still applies for this session via listeners
  }
  modeListeners.forEach((listener) => listener());
}

export default function TeamUp() {
  const [path, setPath] = useState("/"),
    [data, setData] = useState<Screen | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [authError, setAuthError] = useState("");
  // Hydration-safe: first render (server + client) both use DEFAULT_MODE, then
  // useSyncExternalStore swaps in the persisted value after mount.
  const mode = useSyncExternalStore(
    subscribeMode,
    readStoredMode,
    getModeServerSnapshot,
  );
  const [revision, setRevision] = useState(0),
    [editing, setEditing] = useState(false),
    [register, setRegister] = useState(false),
    [ai, setAi] = useState(false),
    [need, setNeed] = useState(""),
    [filters, setFilters] = useState<Record<string, string>>({}),
    [filterApplied, setFilterApplied] = useState(false),
    [joined, setJoined] = useState(false),
    [manageId, setManageId] = useState(""),
    [showTalents, setShowTalents] = useState(false),
    [talents, setTalents] = useState<Person[] | null>(null),
    [talentsError, setTalentsError] = useState(""),
    [messageTab, setMessageTab] = useState<MessageTab>("applications"),
    [step, setStep] = useState(0),
    [draft, setDraft] = useState<Draft>(fresh()),
    [request, setRequest] = useState<{
      type: "application" | "invitation";
      targetId: string;
    } | null>(null),
    [confirm, setConfirm] = useState<{
      request: TeamRequest;
      status: RequestStatus;
    } | null>(null),
    [leavingTeam, setLeavingTeam] = useState<Team | null>(null),
    [returnTo, setReturnTo] = useState<string | null>(null);
  const main = useRef<HTMLElement>(null),
    dialog = useRef<HTMLElement>(null),
    focusBefore = useRef<HTMLElement | null>(null);
  const refresh = () => setRevision((x) => x + 1);
  useEffect(() => {
    const onHash = () => {
      const raw = location.hash.slice(1) || "/";
      const [route, query = ""] = raw.split("?");
      setPath(route || "/");
      setReturnTo(
        safeTeamReturnPath(new URLSearchParams(query).get("returnTo")),
      );
      setRequest(null);
      setConfirm(null);
      setLeavingTeam(null);
      main.current?.scrollTo(0, 0);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError("");
      // Drop any screen from a previous mode/session so a stale Mock identity
      // can never be shown while connected to the real database.
      setData(null);
      try {
        // Production applies the resolved mode only: endpoints/mockAI stored by
        // an older local session must not leak into the deployed app.
        configureService({ ...readStoredServiceConfig(), mode });
        const screen = await loadScreen(
          { path, ai, need, manageId, messageTab },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setData(screen);
          setLoading(false);
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : "加载失败");
          setLoading(false);
        }
      }
    });
    return () => controller.abort();
  }, [path, ai, need, manageId, messageTab, revision, mode]);
  // "找人才" is a plain directory, loaded on demand for the selected team.
  // Kept out of the main screen effect so switching tabs never re-reads all
  // six tables or drops the current selection. State updates happen inside
  // the promise callbacks (never synchronously in the effect body).
  const talentViewerId = data?.user?.id;
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      if (!showTalents || !manageId || !talentViewerId) {
        setTalents(null);
        setTalentsError("");
        return;
      }
      setTalents(null);
      setTalentsError("");
      try {
        const list = await loadTalents(manageId, controller.signal);
        if (!controller.signal.aborted) setTalents(list);
      } catch (e) {
        if (!controller.signal.aborted)
          setTalentsError(e instanceof Error ? e.message : "加载人才失败");
      }
    });
    return () => controller.abort();
  }, [showTalents, manageId, talentViewerId, revision, mode]);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [path, step]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  const close = useCallback(() => {
    setRequest(null);
    setConfirm(null);
    setLeavingTeam(null);
  }, []);
  useEffect(() => {
    if (!request && !confirm && !leavingTeam) return;
    focusBefore.current = document.activeElement as HTMLElement;
    document.body.classList.add("dialog-open");
    const root = dialog.current;
    const focusable = () =>
      Array.from(
        root?.querySelectorAll<HTMLElement>(
          "button,input,select,textarea,a[href]",
        ) || [],
      ).filter((e) => !e.hasAttribute("disabled"));
    focusable()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) close();
      if (e.key === "Tab") {
        const list = focusable(),
          first = list[0],
          last = list.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("dialog-open");
      focusBefore.current?.focus();
    };
  }, [request, confirm, leavingTeam, busy, close]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "操作失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  const user = data?.user;
  const switchUser = (id: string | null) =>
    run(async () => {
      await command("switchUser", { id });
      setStep(0);
      setDraft(fresh(id || ""));
      setManageId("");
      setEditing(false);
      setMessageTab("applications");
      refresh();
    });
  function openRequest(type: "application" | "invitation", targetId: string) {
    if (!user) {
      // Keep the team-detail context through the login round trip; anything
      // else falls back to the current behaviour (login → profile).
      const back = path.startsWith("/teams/")
        ? `?returnTo=${encodeURIComponent(path)}`
        : "";
      location.hash = `/auth${back}`;
      return;
    }
    setRequest({ type, targetId });
  }
  function onForm(work: (f: FormData) => Promise<void>) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void run(() => work(f));
    };
  }
  const text = (f: FormData, k: string) => String(f.get(k) || "");
  const team = data?.teams.find((t) => t.id === manageId);
  const person = (id: string) => data?.people.find((p) => p.id === id);
  const memberList = (t: Team) => (
    <>
      {!user ? (
        <p className="muted">
          {t.roleSummary.join(" · ")}。登录后查看成员列表及公开档案。
        </p>
      ) : (
        t.members.map((m) => (
          <div className="member" key={m.userId}>
            <MemberAvatar
              profile={person(m.userId)?.profile}
              role={m.role}
              captain={m.userId === t.captainId}
              small
            />
            <a href={`#/talent/${m.userId}`}>
              {person(m.userId)?.profile.name || "成员"} ·{" "}
              {person(m.userId)?.profile.school}
            </a>
            <span>
              {m.role} {m.userId === t.captainId ? "· 队长" : ""}
            </span>
            <p className="muted">
              {person(m.userId)
                ?.profile.skills.map((s) => s.name)
                .join(" · ")}
            </p>
          </div>
        ))
      )}
    </>
  );
  const profileForm = (p: Profile) => (
    <form
      id="profile-form"
      onSubmit={onForm(async (f) => {
        const skills = text(f, "skillText")
          .split("\n")
          .filter(Boolean)
          .map((s) => {
            const [name, level = "熟练"] = s.split(/[:：]/);
            if (!["了解", "熟练", "精通"].includes(level.trim()))
              throw Error("技能熟练度请填写了解、熟练或精通");
            return { name: name.trim(), level: level.trim() };
          });
        const o = Object.fromEntries(f);
        delete o.skillText;
        await command("saveProfile", {
          profile: {
            ...p,
            ...o,
            skills,
            hours: Number(f.get("hours")),
            cross: f.has("cross"),
            collaborationModes: [
              f.has("collab-online") ? "线上协作" : null,
              f.has("collab-offline") ? "线下协作" : null,
              f.has("collab-hybrid") ? "混合协作" : null,
            ].filter(Boolean) as string[],
            invitations: f.has("invitations"),
          } as Profile,
        });
        setEditing(false);
        refresh();
        setNotice("档案已保存");
      })}
    >
      <FormSection title="基础信息" icon="person">
      <div className="form-grid">
        {(["name", "school", "major"] as const).map((k, i) => (
          <Field
            key={k}
            label={["昵称", "学校", "专业", "个人简介"][i]}
            name={k}
            value={p[k]}
            required={i < 2}
          />
        ))}
        <Select
          label="年级"
          name="grade"
          list={["大一", "大二", "大三", "大四", "研究生"]}
          value={p.grade}
        />
        <Field label="个人简介" name="bio" value={p.bio} />
      </div>
      </FormSection>
      <FormSection title="能力信息" icon="code">
      <p className="muted">
        每行填写一项，例如 Figma:熟练。熟练度可填：了解、熟练、精通。
      </p>
      <label>
        技能与熟练度
        <textarea
          name="skillText"
          defaultValue={p.skills.map((s) => s.name + ":" + s.level).join("\n")}
        />
      </label>
      <div className="form-grid">
        {(["tools", "experience", "awards", "portfolio"] as const).map(
          (k, i) => (
            <Field
              key={k}
              label={["擅长工具", "参赛经历", "获奖经历", "作品集链接"][i]}
              name={k}
              value={p[k]}
              type={k === "portfolio" ? "url" : "text"}
            />
          ),
        )}
      </div>
      </FormSection>
      <FormSection title="参赛意向" icon="flag">
      <div className="form-grid">
        <Field label="感兴趣的比赛" name="interests" value={p.interests} />
        <Select
          label="比赛类别"
          name="category"
          list={categories}
          value={p.category}
        />
        <Select label="意向角色" name="role" list={roles} value={p.role} />
        <Field
          label="每周可投入时间（小时）"
          name="hours"
          type="number"
          min="1"
          max="100"
          value={p.hours}
          required
        />
        <Select label="参赛目标" name="goal" list={goals} value={p.goal} />
      </div>
      <label className="check">
        <input name="cross" type="checkbox" defaultChecked={p.cross} />
        接受跨校组队
      </label>
      <div className="form-grid" style={{ gridColumn: "1 / -1" }}>
        <p style={{ margin: 0, fontWeight: 600 }}>可接受的协作方式</p>
        {["线上协作", "线下协作", "混合协作"].map((mode, i) => (
          <label className="check" key={mode}>
            <input
              name={["collab-online", "collab-offline", "collab-hybrid"][i]}
              type="checkbox"
              defaultChecked={p.collaborationModes?.includes(mode)}
            />
            {mode}
          </label>
        ))}
      </div>
      <label className="check">
        <input
          name="invitations"
          type="checkbox"
          defaultChecked={p.invitations}
        />
        接收组队邀请
      </label>
      <p className="muted">
        未勾选时，队长无法向你发送组队邀请；取消勾选后，待处理的邀请也可能被判定为失效。
      </p>
      </FormSection>
      <div className="form-submit-bar"><button className="primary" disabled={busy}>
        保存档案
      </button></div>
    </form>
  );
  function commonFields(t: Draft | Team, targetLocked = false) {
    return (
      <div className="common-fields">
      <FormSection title="项目资料" icon="book"><div className="form-grid">
        {"competitionName" in t && (
          <>
            <Field
              label="比赛名称"
              name="competitionName"
              value={t.competitionName}
              required
            />
            <Select
              label="比赛类别"
              name="category"
              list={categories}
              value={t.category}
            />
          </>
        )}
        {(["name", "intro", "idea"] as const).map((k, i) => (
          <Field
            label={["队伍名称", "项目简介", "项目方向"][i]}
            name={k}
            value={t[k]}
            required
            key={k}
          />
        ))}
      </div></FormSection>
      <FormSection title="协作安排" icon="people"><div className="form-grid">
        <Field
          label="目标人数（含现有成员）"
          name="target"
          type="number"
          min="2"
          max="20"
          step="1"
          value={t.target}
          required
          disabled={targetLocked || undefined}
        />
        {targetLocked && (
          <>
            <input type="hidden" name="target" value={t.target} />
            <p className="muted">目标人数暂不支持在线修改</p>
          </>
        )}
        <Select label="参赛目标" name="goal" list={goals} value={t.goal} />
        <Field
          label="每周投入时间（小时）"
          name="hours"
          type="number"
          min="1"
          max="100"
          value={t.hours}
          required
        />
        <Field
          label="协作方式"
          name="collaboration"
          value={t.collaboration}
          required
        />
        <Field
          label="招募截止日期"
          name="deadline"
          type="date"
          value={t.deadline}
          min={"competitionName" in t ? todayInShanghai() : undefined}
          required
        />
      </div></FormSection>
      </div>
    );
  }
  function positionsFrom(f: FormData, ps: Position[]) {
    return readPositionsFromForm(f, ps);
  }
  let content: ReactNode;
  if (!data) content = null;
  else if (path === "/")
    content = (
      <>
        <section className="hero">
          <div className="actions">
            <a
              className="entry-card entry-create"
              href="#/create"
              aria-label="我要组队"
            >
              <span className="entry-icon">
                <Icon name="plus" size={22} />
              </span>
              <div>
                <strong>我要组队</strong>
                <span className="entry-description">发布想法 · 招募伙伴</span>
              </div>
            </a>
            <a
              className="entry-card entry-join"
              href="#/teams"
              aria-label="我要加入"
            >
              <span className="entry-icon">
                <Icon name="people" size={22} />
              </span>
              <div>
                <strong>我要加入</strong>
                <span className="entry-description">发现队伍 · 找到同伴</span>
              </div>
            </a>
          </div>
        </section>
        <div className="section-heading home-section-heading">
          <div>
            <h2>正在招募的队伍</h2>
          </div>
          <a className="text-link" href="#/teams">
            查看全部队伍
            <Icon name="arrow" size={15} />
          </a>
        </div>
        <div className="grid three team-grid">
          {data.teams.map((t) => (
            <TeamCard key={t.id} team={t} people={data.people} />
          ))}
        </div>
        <div className="bottom-note">
          <a href="#/profile">完善个人能力档案</a>
        </div>
      </>
    );
  else if (path === "/auth")
    content = (
      <>
        <Title
          name="登录 / 注册"
          description={data.demo ? "演示账号密码：123456。" : undefined}
        />
        <div className="auth-brand" aria-hidden="true">
          <span className="auth-symbol"><Icon name="people" size={28} /></span>
          <div><strong>teamup</strong><p>让想法找到一起实现的人</p></div>
        </div>
        <div className="card narrow">
          <div className="tabs">
            <button
              className={!register ? "active" : ""}
              onClick={() => setRegister(false)}
            >
              邮箱登录
            </button>
            <button
              className={register ? "active" : ""}
              onClick={() => setRegister(true)}
            >
              注册账号
            </button>
          </div>
          <form
            id="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              const f = new FormData(e.currentTarget);
              setAuthError("");
              setBusy(true);
              void (async () => {
                try {
                  await command("auth", {
                    email: text(f, "email"),
                    password: text(f, "password"),
                    register,
                  });
                  setDraft(fresh());
                  setStep(0);
                  setEditing(register);
                  navigate(returnTo || "/profile");
                  setReturnTo(null);
                  refresh();
                  setNotice(register ? "注册成功，请完善档案" : "登录成功");
                } catch (err) {
                  // Keep the reason on the form so the user can act on it
                  // (e.g. confirm the email before signing in).
                  setAuthError(
                    err instanceof Error ? err.message : "登录失败，请重试",
                  );
                } finally {
                  setBusy(false);
                }
              })();
            }}
          >
            <h2>{register ? "注册账号" : "邮箱登录"}</h2>
            <Field label="邮箱" name="email" type="email" required />
            <Field
              label="密码（至少 6 位）"
              name="password"
              type="password"
              minLength={6}
              required
            />
            {authError && (
              <p className="auth-error" role="alert">
                {authError}
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? register
                  ? "注册中…"
                  : "登录中…"
                : register
                  ? "注册"
                  : "登录"}
            </button>
            {!data.demo && (
              <p className="muted auth-hint">
                注册后请先到邮箱完成验证，再回到「邮箱登录」使用同一邮箱和密码登录。
              </p>
            )}
          </form>
          {data.demo && (
            <>
              <hr />
              <p className="muted">测试账号</p>
              {data.accounts.map((a) => (
                <button
                  key={a.id}
                  className="account"
                  disabled={busy}
                  onClick={() => {
                    void switchUser(a.id);
                    navigate(returnTo || "/profile");
                    setReturnTo(null);
                  }}
                >
                  {a.name} · {a.school}
                </button>
              ))}
            </>
          )}
        </div>
      </>
    );
  else if (path === "/profile")
    content = !user ? (
      <LoginRequired />
    ) : (
      <>
        <Title name="个人能力档案">
          <button className="secondary" onClick={() => setEditing(!editing)}>
            {editing ? "取消编辑" : "编辑档案"}
          </button>
        </Title>
        <div className="card">
          {editing ? (
            profileForm(user.profile)
          ) : (
            <ProfileView profile={user.profile} />
          )}
        </div>
      </>
    );
  else if (path === "/teams") {
    // The deployed app hides the recommendation view completely: the real
    // backend does not provide team matching, so neither a placeholder nor
    // uncomputed scores may appear there. Development and Mock builds keep the
    // simulated recommendations, always labelled as such.
    const aiEnabled = !IS_PRODUCTION_BUILD;
    const showAi = aiEnabled && ai;
    const recommendationUnavailable = showAi && mode === "supabase";
    let teams = data.teams.filter(
      (t) =>
        (!filters.q ||
          [t.name, t.intro, t.competition.name]
            .join("")
            .toLowerCase()
            .includes(filters.q.toLowerCase())) &&
        (!filters.category || t.competition.category === filters.category) &&
        (!filters.role ||
          t.positions.some((p) => p.role === filters.role && p.count > 0)) &&
        (!filters.skill ||
          t.positions.some((p) => p.skills.includes(filters.skill))) &&
        (!filters.goal || t.goal === filters.goal),
    );
    if (showAi)
      teams = [...data.teams].sort(
        (a, b) =>
          (data.matches[b.id]?.score || 0) - (data.matches[a.id]?.score || 0),
      );
    content = (
      <>
        <Title name="队伍广场">
          <a className="button primary" href="#/create">
            发起组队
          </a>
        </Title>
        {aiEnabled && (
          <div className="tabs">
            <button
              className={!showAi ? "active" : ""}
              onClick={() => setAi(false)}
            >
              全部队伍
            </button>
            <button
              className={showAi ? "active" : ""}
              onClick={() => setAi(true)}
            >
              AI 为我推荐
            </button>
          </div>
        )}
        {recommendationUnavailable ? (
          <section className="ai-unavailable" role="status">
            <span><Icon name="spark" size={25} /></span>
            <h3>智能推荐暂不可用</h3>
            <p>你可以先根据比赛、岗位和技能筛选队伍。</p>
            <button className="secondary" onClick={() => setAi(false)}>浏览全部队伍</button>
          </section>
        ) : showAi ? (
          <div className="ai-banner">
            <h3>
              AI 队伍推荐 {data.demo && <span className="tag">模拟结果</span>}
            </h3>
            <p>
              匹配度按技能、时间、比赛类别和参赛目标计算，不代表入队成功率。
            </p>
            <form
              id="match-form"
              className="inline"
              onSubmit={onForm(async (f) => {
                setNeed(text(f, "need"));
                refresh();
              })}
            >
              <label>
                补充参赛需求
                <textarea
                  name="need"
                  rows={3}
                  defaultValue={need}
                  placeholder="例如：想参加科技创新类比赛，担任前端开发，每周可投入 10 小时"
                />
              </label>
              <button className="primary">重新匹配</button>
            </form>
            {data.intent?.text && (
              <p className="intent-summary">
                {data.intent.recognized
                  ? "已识别需求：" + data.intent.labels.join("、")
                  : "暂未识别出具体条件，请填写比赛类别、岗位或每周可投入时间。"}
              </p>
            )}
          </div>
        ) : (
          <details className="filter-panel" open>
            <summary>
              <Icon name="filter" size={15} />
              搜索与筛选
            </summary>
            <form
              id="filter-form"
              className="filters"
              key={JSON.stringify(filters)}
              onChange={() => setFilterApplied(false)}
              onSubmit={onForm(async (f) => {
                setFilters(Object.fromEntries(f) as Record<string, string>);
                setFilterApplied(true);
                setNotice("筛选已应用，队伍结果已更新");
              })}
            >
              <input
                name="q"
                aria-label="搜索队伍"
                placeholder="搜索比赛或队伍名称、项目简介"
                defaultValue={filters.q}
              />
              {["category", "role", "skill", "goal"].map((k, i) => (
                <Select
                  key={k}
                  label={["比赛类别", "招募岗位", "技能要求", "参赛目标"][i]}
                  name={k}
                  list={[
                    "全部",
                    ...[
                      categories,
                      roles,
                      [
                        "JavaScript",
                        "Python",
                        "Figma",
                        "数据分析",
                        "商业分析",
                        "用户研究",
                      ],
                      goals,
                    ][i],
                  ]}
                  value={filters[k]}
                />
              ))}
              <button
                className={
                  filterApplied ? "primary filter-applied" : "secondary"
                }
              >
                {filterApplied && <Icon name="check" size={15} />}
                {filterApplied ? "已筛选" : "筛选"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilters({});
                  setFilterApplied(false);
                  setNotice("已清空筛选");
                }}
              >
                清空筛选
              </button>
            </form>
          </details>
        )}
        {!recommendationUnavailable && <p className="muted result-count" role="status" aria-live="polite">
          {filterApplied && !ai ? "筛选已应用 · " : ""}找到 {teams.length}{" "}
          支队伍
        </p>}
        {recommendationUnavailable ? null : showAi && !user ? (
          <LoginRequired />
        ) : teams.length ? (
          <div className={`grid three team-grid${showAi ? " recommendation-grid" : ""}`}>
            {teams.map((t) => (
              <TeamCard
                key={t.id}
                team={t}
                people={data.people}
                match={showAi ? data.matches[t.id] : undefined}
                viewer={user?.profile}
                need={need}
              />
            ))}
          </div>
        ) : (
          <Empty>没有找到符合条件的队伍，可调整需求后重新匹配</Empty>
        )}
      </>
    );
  } else if (path.startsWith("/teams/")) {
    const t = data.teams[0];
    content = !t ? (
      <Empty>队伍不存在</Empty>
    ) : (
      <>
        <section className="team-detail-hero">
          <div className="detail-category">
            <Icon name="school" size={16} />
            {t.competition.category}
          </div>
          <div className="row">
            <h1>{t.name}</h1>
            <span className="status" data-status={t.status}>
              {t.status}
            </span>
          </div>
          <p>{t.intro}</p>
        </section>
        <div className="detail-layout">
          <div>
            <div className="card project-info-card">
              <h2>项目与比赛</h2>
              <div className="competition-banner">
                <span className="competition-banner-icon"><Icon name="award" size={23} /></span>
                <div><h3>{t.competition.name}</h3><span className="competition-category-label">{t.competition.category}</span></div>
              </div>
              <Disclosure
                title="项目细节与协作"
                meta={`${t.goal} · 每周 ${t.hours} 小时`}
                icon="flag"
              >
                <div className="project-direction">
                  <div className="project-subheading"><Icon name="book" size={16} /><span>项目方向</span></div>
                  <p>{t.idea}</p>
                </div>
                <dl className="project-facts">
                  <div data-fact="category"><dt><Icon name="grid" size={17} />比赛类别</dt><dd>{t.competition.category}</dd></div>
                  <div data-fact="goal"><dt><Icon name="flag" size={17} />参赛目标</dt><dd>{t.goal}</dd></div>
                  <div data-fact="hours"><dt><Icon name="clock" size={17} />每周投入时间</dt><dd><strong>{t.hours}</strong><span> 小时</span></dd></div>
                  <div data-fact="deadline"><dt><Icon name="calendar" size={17} />招募截止日期</dt><dd>{t.deadline}</dd></div>
                </dl>
                <div className="collaboration-row">
                  <span className="collaboration-icon"><Icon name="people" size={19} /></span>
                  <div><span>协作方式</span><strong>{t.collaboration}</strong></div>
                </div>
              </Disclosure>
            </div>
            <div className="card">
              <h2>
                团队成员{" "}
                <small>
                  {t.memberCount} / {t.target} 人
                </small>
              </h2>
              <div className="member-summary-strip">
                <AvatarGroup team={t} people={data.people} />
                <Icon name="people" size={19} />
              </div>
              <Disclosure
                title="查看成员名单"
                meta={`${t.memberCount} 位成员`}
                icon="people"
              >
                {memberList(t)}
              </Disclosure>
            </div>
          </div>
          <aside className="card">
            <h2>招募岗位</h2>
            {t.positions.map((p) => (
              <PositionCard key={p.id} position={p} />
            ))}
            <button
              className="primary full"
              disabled={!canRecruit(t)}
              onClick={() => openRequest("application", t.id)}
            >
              申请加入
            </button>
          </aside>
        </div>
      </>
    );
  } else if (path === "/create") {
    const steps = ["比赛项目", "现有成员", "招募需求", "AI 解析", "确认发布"];
    content = !user ? (
      <LoginRequired />
    ) : (
      <>
        <Title name="发起组队" />
        <StepProgress steps={steps} current={step} />
        <div className="card">
          <form
            id="create-form"
            key={step}
            onSubmit={onForm(async (f) => {
              let d = { ...draft };
              if (step === 0)
                d = {
                  ...d,
                  ...Object.fromEntries(f),
                  target: Number(f.get("target")),
                  hours: Number(f.get("hours")),
                  members: [{ userId: user.id, role: user.profile.role }],
                } as Draft;
              if (step === 1)
                d.members = [{ userId: user.id, role: text(f, "captainRole") }];
              if (step === 2) {
                d.need = text(f, "need");
                d.analysis = await command("analyze", {
                  draft: d,
                  need: d.need,
                });
                d.positions = d.analysis.positions;
              }
              if (step === 4) {
                d.positions = positionsFrom(f, d.positions).map((p) => ({
                  ...p,
                  // In the wizard `count` is the planned headcount entered by
                  // the captain; keep the two fields consistent before publish.
                  totalCount: p.count,
                }));
                const capacityError = validatePositionCapacity(
                  d.positions,
                  d.target,
                );
                if (capacityError) throw Error(capacityError);
                await command("publish", { draft: d });
                setManageId("");
                setShowTalents(false);
                setJoined(false);
                setDraft(fresh(user.id));
                setStep(0);
                navigate("/my-teams");
                refresh();
                setNotice("队伍已发布");
                return;
              }
              setDraft(d);
              setStep(step + 1);
            })}
          >
            <h2>{steps[step]}</h2>
            {step === 0 ? (
              commonFields(draft)
            ) : step === 1 ? (
              <>
                <p className="muted">
                  你是队长，将自动加入队伍。其他成员须通过申请或邀请确认后加入。
                </p>
                <p>
                  {user.profile.name} ·{" "}
                  {user.profile.skills.map((s) => s.name).join("、")}
                </p>
                <Select
                  label="队长角色"
                  name="captainRole"
                  list={roles}
                  value={draft.members[0]?.role}
                />
              </>
            ) : step === 2 ? (
              <>
                <label>
                  招募需求
                  <textarea
                    name="need"
                    required
                    defaultValue={draft.need}
                    placeholder="例如：已有产品设计成员，还需要前端开发和算法开发。"
                  />
                </label>
                <p className="muted">
                  {data.demo
                    ? "AI 需求解析 · 模拟结果"
                    : "提交后将由 AI 分析比赛、项目与招募需求，推荐岗位和人数可在下一步手动调整。"}
                </p>
              </>
            ) : step === 3 ? (
              <>
                <AIInsight
                  title="AI 需求解析"
                  demo={analysisIsDemo(draft.analysis, data.demo)}
                >
                  {draft.analysis?.reason && (
                    <>
                      <h3>需求分析</h3>
                      <p>{draft.analysis.reason}</p>
                    </>
                  )}
                  <h3>已有能力</h3>
                  <p>
                    {draft.analysis?.existing.join("、") || "尚无已填写的技能"}
                  </p>
                  <h3>建议补充的角色</h3>
                  <p>{draft.analysis?.gaps.join("、") || "暂无明确缺口"}</p>
                  {draft.analysis?.recruitmentIntro && (
                    <>
                      <h3>招募文案建议</h3>
                      <p>{draft.analysis.recruitmentIntro}</p>
                    </>
                  )}
                  {!!draft.analysis?.suggestions?.length && (
                    <>
                      <h3>协作建议</h3>
                      <ul>
                        {draft.analysis.suggestions.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </AIInsight>
                {draft.positions.length ? (
                  draft.positions.map((p) => (
                    <PositionCard key={p.id} position={p} />
                  ))
                ) : (
                  <p className="muted">
                    当前没有剩余招募名额，AI 未生成招募岗位。
                  </p>
                )}
                <p className="muted">
                  以上岗位和人数为 AI
                  建议，可在下一步手动调整；发布前仍需你确认。
                </p>
              </>
            ) : (
              <>
                <h3>
                  {draft.name} · {draft.competitionName}
                </h3>
                <p>{draft.intro}</p>
                <p className="muted">
                  可添加多个岗位，每个岗位独立设置名称、技能和人数。无需招募的岗位填
                  0；所有岗位人数合计不能超过目标人数减 1（队长占 1 人）。
                </p>
                <PositionEditor
                  positions={draft.positions}
                  target={draft.target}
                />
              </>
            )}
            <div className="actions">
              {step > 0 && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setStep(step - 1)}
                >
                  上一步
                </button>
              )}
              <button className="primary" disabled={busy}>
                {step === 4
                  ? "发布队伍"
                  : step === 2
                    ? "解析招募需求"
                    : "下一步"}
              </button>
            </div>
          </form>
        </div>
      </>
    );
  } else if (path === "/my-teams") {
    const teams = data.teams.filter((t) =>
      joined ? t.captainId !== user?.id : t.captainId === user?.id,
    );
    content = !user ? (
      <LoginRequired />
    ) : (
      <>
        <Title name="我的队伍">
          <a className="button primary" href="#/create">
            发起组队
          </a>
        </Title>
        <div className="tabs">
          <button
            className={!joined ? "active" : ""}
            onClick={() => {
              setJoined(false);
              setManageId("");
            }}
          >
            我创建的队伍
          </button>
          <button
            className={joined ? "active" : ""}
            onClick={() => {
              setJoined(true);
              setManageId("");
            }}
          >
            我加入的队伍
          </button>
        </div>
        {teams.length ? (
          <div className="team-selector">
            {teams.map((t) => (
              <button
                key={t.id}
                className={t.id === manageId ? "primary" : "secondary"}
                aria-expanded={t.id === manageId}
                aria-controls={
                  t.id === manageId ? "workspace-panel" : undefined
                }
                onClick={() => {
                  setManageId(t.id === manageId ? "" : t.id);
                  setShowTalents(false);
                }}
              >
                <span className="selector-team-icon"><Icon name="people" size={20} /></span>
                <span className="selector-team-copy"><span>{t.name}</span><small>{t.memberCount}/{t.target} 位成员 · {t.status}</small></span>
                <Icon name="chevron" size={17} />
              </button>
            ))}
          </div>
        ) : (
          <Empty>{joined ? "你还没有加入队伍" : "你还没有创建队伍"}</Empty>
        )}
        {team && (
          <div className="card workspace-card" id="workspace-panel">
            <div className="workspace-summary">
              <div className="row">
                <h2>{team.name}</h2>
                <a className="text-link" href={`#/teams/${team.id}`}>
                  查看队伍
                </a>
              </div>
              <div className="row">
                <AvatarGroup team={team} people={data.people} />
                <span className="team-goal">
                  <Icon name="flag" size={13} />
                  {team.goal}
                </span>
              </div>
            </div>
            <section className="workspace-members">
              <h3>
                团队成员 · {team.memberCount}/{team.target}
              </h3>
              {memberList(team)}
            </section>
            {team.captainId === user.id ? (
              <>
                <div className="tabs">
                  <button
                    className={!showTalents ? "active" : ""}
                    onClick={() => setShowTalents(false)}
                  >
                    队伍信息与招募岗位
                  </button>
                  <button
                    className={showTalents ? "active" : ""}
                    onClick={() => setShowTalents(true)}
                  >
                    找人才
                  </button>
                  <a className="button" href="#/messages">
                    审核加入申请
                  </a>
                </div>
                {showTalents ? (
                  <>
                    <p className="muted">
                      这里列出已开启「接收组队邀请」、且尚未加入本队伍的人才。
                      查看档案后可向对方发出组队邀请。
                    </p>
                    {talentsError ? (
                      <p role="alert">{talentsError}</p>
                    ) : !talents ? (
                      <p role="status">正在加载人才…</p>
                    ) : talents.length ? (
                      <div className="grid two">
                        {talents.map((p) => (
                          <TalentCard key={p.id} person={p} />
                        ))}
                      </div>
                    ) : (
                      <Empty>
                        暂无可邀请的人才。请稍后再来，或让其他用户在个人档案中开启「接收组队邀请」。
                      </Empty>
                    )}
                  </>
                ) : (
                  <form
                    id="team-edit"
                    // Remount after a save when the persisted positions change,
                    // so just-added/deleted rows are reflected immediately
                    // instead of waiting for a full page reload.
                    key={`${team.id}-${revision}-${team.positions
                      .map(
                        (p) => `${p.id}:${p.role}:${p.count}:${p.totalCount}`,
                      )
                      .join("|")}`}
                    onSubmit={onForm(async (f) => {
                      const target = Number(f.get("target"));
                      const positions = positionsFrom(f, team.positions);
                      const capacityError = validatePositionCapacity(
                        positions,
                        target,
                        // An established team may have zero open seats left.
                        { requireOpenPosition: false },
                      );
                      if (capacityError) throw Error(capacityError);
                      const patch = {
                        ...Object.fromEntries(f),
                        target,
                        hours: Number(f.get("hours")),
                        positions,
                      } as Partial<Team> & Record<string, unknown>;
                      for (const key of Object.keys(patch)) {
                        if (
                          key === "position_count" ||
                          /^(position_id_|role_|skills_|count_)/.test(key)
                        )
                          delete patch[key];
                      }
                      await command("updateTeam", {
                        id: team.id,
                        patch: patch as Partial<Team>,
                      });
                      refresh();
                      setNotice("修改已保存");
                    })}
                  >
                    {commonFields(team, mode === "supabase")}
                    <label>
                      招募状态
                      <select
                        name="status"
                        defaultValue={team.status}
                        onChange={(e) => {
                          if (
                            e.target.value === "已结束" &&
                            team.status !== "已结束" &&
                            !window.confirm(
                              "确认将招募状态改为「已结束」？保存后队伍将不再接受新的申请和邀请。",
                            )
                          )
                            e.target.value = team.status;
                        }}
                      >
                        {["招募中", "暂停招募", "已结束"].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    <h3>招募岗位管理</h3>
                    <PositionEditor
                      positions={team.positions}
                      target={team.target}
                      requireOpenPosition={false}
                    />
                    <button className="primary" disabled={busy}>
                      保存修改
                    </button>
                  </form>
                )}
              </>
            ) : (
              <>
                <p className="muted">队伍信息由队长管理。</p>
                {team.members.some((m) => m.userId === user.id) && (
                  <div className="actions">
                    <button
                      className="secondary leave-team"
                      disabled={busy}
                      onClick={() => setLeavingTeam(team)}
                    >
                      退出队伍
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </>
    );
  } else if (path.startsWith("/talent/")) {
    const p = person(path.split("/")[2]);
    const isSelf = !!user && p?.id === user.id;
    // Mirror create_request() preconditions so the entry explains itself
    // instead of failing with a raw RPC error after the click.
    const block = user ? invitationBlock(data.teams, user.id) : "no-team";
    content = !user ? (
      <LoginRequired />
    ) : !p ? (
      <Empty>人才不存在</Empty>
    ) : (
      <>
        <Title name="个人能力档案">
          {!isSelf && (
            <button
              className="primary"
              disabled={busy || block !== null}
              title={invitationBlockMessage(block) || "向这位人才发送组队邀请"}
              onClick={() => openRequest("invitation", p.id)}
            >
              邀请组队
            </button>
          )}
        </Title>
        {!isSelf && block !== null && (
          <p className="muted">{invitationBlockMessage(block)}</p>
        )}
        <div className="card">
          <ProfileView profile={p.profile} />
        </div>
      </>
    );
  } else if (path === "/messages") {
    const received = !messageTab.startsWith("sent"),
      type =
        messageTab === "applications" || messageTab === "sentapps"
          ? "application"
          : "invitation";
    const requests = data.requests
      .filter(
        (r) => r.type === type && (received ? r.toId : r.fromId) === user?.id,
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    content = !user ? (
      <LoginRequired />
    ) : (
      <>
        <Title name="消息中心" />
        <div className="tabs">
          {tabs.map(([k, label]) => (
            <button
              className={k === messageTab ? "active" : ""}
              key={k}
              onClick={() => setMessageTab(k)}
            >
              {label}
              {!!data.counts[k] && (
                <span className="message-tab-badge" aria-hidden="true">
                  {data.counts[k]}
                </span>
              )}
            </button>
          ))}
        </div>
        {requests.length ? (
          requests.map((r) => {
            const t = data.teams.find((t) => t.id === r.teamId),
              p = person(received ? r.fromId : r.toId);
            return (
              <MessageCard
                key={r.id}
                request={r}
                person={p}
                team={t}
                type={type}
                profileHref={`#/talent/${encodeURIComponent(received ? r.fromId : r.toId)}?from=messages`}
              >
                <a
                  className="button secondary request-profile-link"
                  href={`#/talent/${encodeURIComponent(received ? r.fromId : r.toId)}?from=messages`}
                >
                  {received && type === "application"
                    ? "查看申请人详情"
                    : "查看档案"}
                </a>
                {r.status === "待处理" &&
                  (received ? (
                    <>
                      <button
                        className="primary"
                        onClick={() =>
                          setConfirm({ request: r, status: "已接受" })
                        }
                      >
                        {type === "application" ? "通过申请" : "接受邀请"}
                      </button>
                      <button
                        className="secondary"
                        onClick={() =>
                          setConfirm({ request: r, status: "已拒绝" })
                        }
                      >
                        {type === "application" ? "拒绝申请" : "拒绝邀请"}
                      </button>
                    </>
                  ) : (
                    <button
                      className="secondary"
                      onClick={() =>
                        setConfirm({ request: r, status: "已撤回" })
                      }
                    >
                      {type === "application" ? "撤回申请" : "撤回邀请"}
                    </button>
                  ))}
              </MessageCard>
            );
          })
        ) : (
          <Empty>
            {
              {
                applications: "没有收到加入申请",
                invitations: "没有收到组队邀请",
                sentapps: "还没有发出加入申请",
                sentinvites: "还没有发出组队邀请",
              }[messageTab]
            }
          </Empty>
        )}
      </>
    );
  } else content = <Empty>页面不存在</Empty>;
  const subpage =
    path.startsWith("/teams/") ||
    path.startsWith("/talent/") ||
    path === "/create" ||
    path === "/auth";
  const unread = data
    ? Object.values(data.counts).reduce((s, n) => s + n, 0)
    : 0;
  return (
    <>
      <div id="app">
        <header className="app-header">
          {!subpage && <a className="app-wordmark" href="#/" aria-label="teamup 首页">teamup<span /></a>}
          {subpage && (
            <button
              className="back icon"
              aria-label="返回"
              onClick={() => {
                // A talent page opened from the message centre returns there,
                // so the reviewer keeps the request list in context.
                const fromMessages =
                  new URLSearchParams(
                    location.hash.split("?")[1] || "",
                  ).get("from") === "messages";
                location.hash = path.startsWith("/talent/")
                  ? fromMessages
                    ? "/messages"
                    : "/my-teams"
                  : path.startsWith("/teams/")
                    ? "/teams"
                    : "/";
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
          )}
          {/* Debug-only affordance: the deployed app has a single data source,
              so neither the label nor the toggle exists there. */}
          {!IS_PRODUCTION_BUILD && (
            <button
              className="quiet"
              disabled={busy || loading}
              title="切换演示数据与真实 Supabase 数据库"
              onClick={() => {
                const next: ServiceMode =
                  mode === "supabase" ? "mock" : "supabase";
                setStoredMode(next);
                setNotice(
                  next === "supabase"
                    ? "已切换到真实 Supabase 数据库"
                    : "已切换到演示数据",
                );
              }}
            >
              {mode === "supabase" ? "真实数据库" : "演示模式"}
            </button>
          )}
          <div className="header-account">
            {user ? (
              <>
                {data?.demo ? (
                  <select
                    aria-label="切换测试账号"
                    value={user.id}
                    disabled={busy || loading}
                    onChange={(e) => void switchUser(e.target.value)}
                  >
                    {data.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="account-name" title={user.email || user.id}>
                    {user.profile.name || user.email || "已登录"}
                  </span>
                )}
                <button
                  className="quiet"
                  disabled={busy}
                  onClick={() => {
                    void switchUser(null);
                    location.hash = "/auth";
                  }}
                >
                  退出
                </button>
              </>
            ) : (
              <a className="button secondary" href="#/auth">
                登录
              </a>
            )}
          </div>
        </header>
        <main
          ref={main}
          data-page={path.split("/")[1] || "home"}
          aria-busy={loading || busy}
        >
          {loading ? (
            <div className="empty" role="status">
              正在加载…
            </div>
          ) : error ? (
            <div className="empty" role="alert">
              {error}
              <button onClick={refresh}>重试</button>
            </div>
          ) : (
            content
          )}
        </main>
        <BottomNavigation path={path} unread={unread} />
      </div>
      <div id="modal">
        {(request || confirm || leavingTeam) && (
          <div className="overlay">
            <section
              ref={dialog}
              className="dialog"
              role="dialog"
              aria-modal="true"
              aria-label={
                leavingTeam
                  ? "退出队伍确认"
                  : confirm
                    ? "确认处理请求"
                    : request?.type === "application"
                      ? "申请加入"
                      : "组队邀请"
              }
            >
              {leavingTeam ? (
                <>
                  <div className="row">
                    <h2>确认退出「{leavingTeam.name}」？</h2>
                    <button
                      className="icon"
                      aria-label="关闭"
                      disabled={busy}
                      onClick={close}
                    >
                      ×
                    </button>
                  </div>
                  <dl className="match-facts">
                    <div>
                      <dt>队伍</dt>
                      <dd>{leavingTeam.name}</dd>
                    </div>
                    <div>
                      <dt>当前成员</dt>
                      <dd>
                        {leavingTeam.memberCount}/{leavingTeam.target} 人
                      </dd>
                    </div>
                    <div>
                      <dt>我的岗位</dt>
                      <dd>
                        {leavingTeam.members.find((m) => m.userId === user?.id)
                          ?.role || "普通成员"}
                      </dd>
                    </div>
                  </dl>
                  <p className="muted confirm-consequence">
                    确认后立即退出，不需要队长审批。你将不再是该队伍成员，对应岗位的剩余名额恢复
                    1
                    人；其他成员、队伍和岗位不受影响。队伍中与你相关的待处理申请或邀请会被标记为「已失效」，不会被事后接受而把你重新加入；已接受、已拒绝等历史记录保留。
                  </p>
                  <div className="actions">
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={close}
                    >
                      取消
                    </button>
                    <button
                      className="primary leave-team"
                      data-action="confirm-leave"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const name = leavingTeam.name;
                          await command("leave", { teamId: leavingTeam.id });
                          close();
                          setManageId("");
                          refresh();
                          setNotice(`已退出「${name}」`);
                        })
                      }
                    >
                      确认退出
                    </button>
                  </div>
                </>
              ) : request ? (
                <RequestForm
                  request={request}
                  close={close}
                  busy={busy}
                  submit={onForm(async (f) => {
                    await command("send", {
                      ...request,
                      teamId: text(f, "teamId"),
                      positionId: text(f, "positionId"),
                      message: text(f, "message"),
                    });
                    close();
                    refresh();
                    setNotice(
                      request.type === "application"
                        ? "申请已提交，等待队长审核"
                        : "邀请已发送，等待对方确认",
                    );
                  })}
                />
              ) : (
                confirm && (
                  <>
                    <div className="row">
                      <h2>
                        {confirm.status === "已接受"
                          ? "接受"
                          : confirm.status === "已拒绝"
                            ? "拒绝"
                            : "撤回"}
                        这条
                        {confirm.request.type === "application"
                          ? "申请"
                          : "邀请"}
                        ？
                      </h2>
                      <button
                        className="icon"
                        aria-label="关闭"
                        disabled={busy}
                        onClick={close}
                      >
                        ×
                      </button>
                    </div>
                    <dl className="match-facts">
                      <div>
                        <dt>队伍</dt>
                        <dd>
                          {data?.teams.find(
                            (t) => t.id === confirm.request.teamId,
                          )?.name || "队伍不可用"}
                        </dd>
                      </div>
                      <div>
                        <dt>岗位</dt>
                        <dd>
                          {data?.teams
                            .find((t) => t.id === confirm.request.teamId)
                            ?.positions.find(
                              (p) => p.id === confirm.request.positionId,
                            )?.role || "岗位已调整"}
                        </dd>
                      </div>
                      <div>
                        <dt>相关成员</dt>
                        <dd>
                          {person(confirm.request.personId)?.profile.name ||
                            "成员"}
                        </dd>
                      </div>
                    </dl>
                    <p className="muted confirm-consequence">
                      {confirm.status === "已接受"
                        ? "确认后相关成员将加入队伍，岗位仍须有剩余名额。"
                        : "仅处理这条请求。"}
                      其他申请和邀请不会一并处理。
                    </p>
                    <div className="actions">
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={close}
                      >
                        取消
                      </button>
                      <button
                        className="primary"
                        data-action="confirm-respond"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            const result = await command("respond", {
                              id: confirm.request.id,
                              status: confirm.status,
                            });
                            close();
                            refresh();
                            setNotice(result);
                          })
                        }
                      >
                        确认
                        {confirm.status === "已接受"
                          ? "接受"
                          : confirm.status === "已拒绝"
                            ? "拒绝"
                            : "撤回"}
                      </button>
                    </div>
                  </>
                )
              )}
            </section>
          </div>
        )}
      </div>
      <div id="toast" role="status" className={notice ? "visible" : ""}>
        {notice}
      </div>
    </>
  );
}
function RequestForm({
  request,
  close,
  busy,
  submit,
}: {
  request: { type: "application" | "invitation"; targetId: string };
  close: () => void;
  busy: boolean;
  submit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const [teams, setTeams] = useState<Team[] | null>(null),
    [teamId, setTeamId] = useState(""),
    [positionId, setPositionId] = useState(""),
    [block, setBlock] = useState<InvitationBlock | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    loadScreen(
      {
        path:
          request.type === "application"
            ? `/teams/${request.targetId}`
            : "/my-teams",
      },
      c.signal,
    )
      .then((s) => {
        if (c.signal.aborted) return;
        // Both paths reuse the shared recruitment checks so the entry and the
        // modal never disagree, and both use Asia/Shanghai's calendar date.
        const list =
          request.type === "application"
            ? s.teams.filter((t) => canRecruit(t))
            : invitableTeams(s.teams, s.user?.id);
        setTeams(list);
        setBlock(
          request.type === "invitation"
            ? invitationBlock(s.teams, s.user?.id)
            : null,
        );
        setTeamId(list[0]?.id || "");
        setPositionId(list[0] ? openPositions(list[0])[0]?.id || "" : "");
        setError("");
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [request, retry]);
  const selected = teams?.find((t) => t.id === teamId);
  const positions = selected ? openPositions(selected) : [];
  const current = positions.find((p) => p.id === positionId);
  return (
    <form id="request-form" onSubmit={submit}>
      <div className="row">
        <h2>{request.type === "application" ? "申请加入队伍" : "邀请组队"}</h2>
        <button
          type="button"
          className="icon"
          aria-label="关闭"
          disabled={busy}
          onClick={close}
        >
          ×
        </button>
      </div>
      {error ? (
        <p role="alert">
          {error}
          <button type="button" onClick={() => setRetry((x) => x + 1)}>
            重试
          </button>
        </p>
      ) : !teams ? (
        <p role="status">正在加载…</p>
      ) : !teams.length ? (
        <Empty>
          {request.type === "application"
            ? "该队伍暂无开放且仍有名额的招募岗位"
            : invitationBlockMessage(block) || "暂无可邀请成员的队伍"}
        </Empty>
      ) : (
        <>
          <label>
            队伍
            <select
              name="teamId"
              id="request-team"
              value={teamId}
              onChange={(e) => {
                const next = teams.find((t) => t.id === e.target.value);
                setTeamId(e.target.value);
                setPositionId(next ? openPositions(next)[0]?.id || "" : "");
              }}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {request.type === "invitation"
                    ? ` · 剩余 ${teamRemainingSlots(t)} 个名额`
                    : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            招募岗位
            <select
              name="positionId"
              id="request-position"
              value={positionId}
              onChange={(e) => setPositionId(e.target.value)}
              required
            >
              {positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.role} · 剩余 {p.count} 人
                </option>
              ))}
            </select>
          </label>
          {selected && (
            <p className="muted" data-testid="request-capacity">
              队伍剩余名额 {teamRemainingSlots(selected)} 人 ·{" "}
              {current
                ? `${current.role}剩余 ${current.count} 人`
                : "请选择岗位"}
            </p>
          )}
          <label>
            {request.type === "application" ? "申请" : "邀请"}留言
            <textarea name="message" required maxLength={1000} />
          </label>
          <p className="muted">
            {request.type === "application"
              ? "申请通过后加入队伍。"
              : "对方接受邀请后加入队伍。"}
            确认时岗位仍需有剩余名额。
          </p>
          <button className="primary" disabled={busy}>
            {request.type === "application" ? "提交申请" : "发送邀请"}
          </button>
        </>
      )}
    </form>
  );
}
