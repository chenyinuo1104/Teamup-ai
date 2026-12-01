"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  command,
  loadScreen,
  configureService,
  type ServiceConfig,
} from "./services/service";
import type {
  Screen,
  Team,
  Profile,
  Draft,
  MessageTab,
  RequestStatus,
  TeamRequest,
  Position,
} from "./types";
import {
  categories,
  roles,
  goals,
  Field,
  Select,
  Title,
  Empty,
  LoginRequired,
  TeamCard,
  PositionCard,
  ProfileView,
  PositionEditor,
  Score,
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
const icons = [
  "M3 10 12 3l9 7v10H14v-7H9v7H3Z",
  "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87",
  "M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z",
  "M20 21v-2a7 7 0 0 0-14 0v2M13 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
];
function navigate(path: string) {
  window.location.hash = path;
}
export default function TeamUp() {
  const [path, setPath] = useState("/"),
    [data, setData] = useState<Screen | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0),
    [editing, setEditing] = useState(false),
    [register, setRegister] = useState(false),
    [ai, setAi] = useState(false),
    [need, setNeed] = useState(""),
    [filters, setFilters] = useState<Record<string, string>>({}),
    [joined, setJoined] = useState(false),
    [manageId, setManageId] = useState(""),
    [manageAI, setManageAI] = useState(false),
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
    } | null>(null);
  const main = useRef<HTMLElement>(null),
    dialog = useRef<HTMLElement>(null),
    focusBefore = useRef<HTMLElement | null>(null);
  const refresh = () => setRevision((x) => x + 1);
  useEffect(() => {
    const onHash = () => {
      setPath(location.hash.slice(1) || "/");
      setRequest(null);
      setConfirm(null);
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
      try {
        const value = localStorage.getItem("teamup-service-config");
        configureService(
          value ? (JSON.parse(value) as ServiceConfig) : { mode: "mock" },
        );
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
  }, [path, ai, need, manageId, messageTab, revision]);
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
  }, []);
  useEffect(() => {
    if (!request && !confirm) return;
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
  }, [request, confirm, busy, close]);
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
      location.hash = "/auth";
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
  const canRecruit = (t: Team) =>
    t.status === "招募中" &&
    t.deadline >= new Date().toISOString().slice(0, 10) &&
    t.memberCount < t.target &&
    t.positions.some((p) => p.count > 0);
  const memberList = (t: Team) => (
    <>
      {!user ? (
        <p className="muted">
          {t.roleSummary.join(" · ")}。登录后查看成员列表及公开档案。
        </p>
      ) : (
        t.members.map((m) => (
          <div className="member" key={m.userId}>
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
            online: f.has("online"),
            invitations: f.has("invitations"),
          } as Profile,
        });
        setEditing(false);
        refresh();
        setNotice("档案已保存");
      })}
    >
      <h2>基础信息</h2>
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
      <h2>能力信息</h2>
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
      <h2>参赛意向</h2>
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
      {(["cross", "online", "invitations"] as const).map((k, i) => (
        <label className="check" key={k}>
          <input name={k} type="checkbox" defaultChecked={p[k]} />
          {["接受跨校组队", "接受线上协作", "接收组队邀请"][i]}
        </label>
      ))}
      <button className="primary" disabled={busy}>
        保存档案
      </button>
    </form>
  );
  function commonFields(t: Draft | Team) {
    return (
      <div className="form-grid">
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
        <Field
          label="目标人数（含现有成员）"
          name="target"
          type="number"
          min="2"
          max="20"
          value={t.target}
          required
        />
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
          min={
            "competitionName" in t
              ? new Date().toISOString().slice(0, 10)
              : undefined
          }
          required
        />
      </div>
    );
  }
  function positionsFrom(f: FormData, ps: Position[]) {
    return ps.map((p, i) => ({
      ...p,
      role: text(f, `role_${i}`),
      skills: text(f, `skills_${i}`)
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean),
      count: Number(f.get(`count_${i}`)),
    }));
  }
  let content: ReactNode;
  if (!data) content = null;
  else if (path === "/")
    content = (
      <>
        <section className="hero">
          <div>
            <div className="actions">
              <a className="button primary" href="#/create">
                我要组队
              </a>
              <a className="button secondary" href="#/teams">
                我要加入
              </a>
            </div>
          </div>
        </section>
        <div className="section-heading">
          <h2>正在招募的队伍</h2>
          <a className="text-link" href="#/teams">
            查看全部队伍
          </a>
        </div>
        <div className="grid three">
          {data.teams.map((t) => (
            <TeamCard key={t.id} team={t} />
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
        <div className="card narrow">
          <div className="tabs">
            <button onClick={() => setRegister(false)}>邮箱登录</button>
            <button onClick={() => setRegister(true)}>注册账号</button>
          </div>
          <form
            id="auth-form"
            onSubmit={onForm(async (f) => {
              await command("auth", {
                email: text(f, "email"),
                password: text(f, "password"),
                register,
              });
              setDraft(fresh());
              setStep(0);
              setEditing(register);
              navigate("/profile");
              refresh();
              setNotice(register ? "注册成功，请完善档案" : "登录成功");
            })}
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
            <button className="primary" disabled={busy}>
              {register ? "注册" : "登录"}
            </button>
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
                    navigate("/profile");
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
    if (ai)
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
        <div className="tabs">
          <button className={!ai ? "active" : ""} onClick={() => setAi(false)}>
            全部队伍
          </button>
          <button className={ai ? "active" : ""} onClick={() => setAi(true)}>
            AI 为我推荐
          </button>
        </div>
        {ai ? (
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
                <input
                  name="need"
                  defaultValue={need}
                  placeholder="例如：想参加科技创新类比赛"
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
            <summary>搜索与筛选</summary>
            <form
              id="filter-form"
              className="filters"
              key={JSON.stringify(filters)}
              onSubmit={onForm(async (f) =>
                setFilters(Object.fromEntries(f) as Record<string, string>),
              )}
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
              <button className="secondary">筛选</button>
              <button type="button" onClick={() => setFilters({})}>
                清空筛选
              </button>
            </form>
          </details>
        )}
        <p className="muted result-count">找到 {teams.length} 支队伍</p>
        {ai && !user ? (
          <LoginRequired />
        ) : teams.length ? (
          <div className="grid three">
            {teams.map((t) => (
              <TeamCard
                key={t.id}
                team={t}
                match={ai ? data.matches[t.id] : undefined}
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
        <Title name={t.name} description={t.intro}>
          <span className="status">{t.status}</span>
        </Title>
        <div className="detail-layout">
          <div>
            <div className="card">
              <h2>项目与比赛</h2>
              <p>{t.competition.name}</p>
              <p>{t.idea}</p>
              <div className="facts">
                <div>
                  比赛类别<b>{t.competition.category}</b>
                </div>
                <div>
                  参赛目标<b>{t.goal}</b>
                </div>
                <div>
                  每周投入时间<b>{t.hours} 小时</b>
                </div>
                <div>
                  招募截止日期<b>{t.deadline}</b>
                </div>
              </div>
              <h3>协作方式</h3>
              <p>{t.collaboration}</p>
            </div>
            <div className="card">
              <h2>
                团队成员{" "}
                <small>
                  {t.memberCount} / {t.target} 人
                </small>
              </h2>
              {memberList(t)}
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
        <div className="stepper">
          {steps.map((s, i) => (
            <span className={i === step ? "active" : ""} key={s}>
              <b>{i + 1}</b>
              <small>{s}</small>
            </span>
          ))}
        </div>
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
                d.positions = positionsFrom(f, d.positions);
                const t = await command("publish", { draft: d });
                setManageId(t.id);
                setManageAI(false);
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
                {data.demo && <p className="muted">AI 需求解析为模拟结果。</p>}
              </>
            ) : step === 3 ? (
              <>
                <div className="ai-banner">
                  <span className="eyebrow">
                    AI 需求解析{draft.analysis?.demo ? " · 模拟结果" : ""}
                  </span>
                  <h3>已有能力</h3>
                  <p>
                    {draft.analysis?.existing.join("、") || "尚无已填写的技能"}
                  </p>
                  <h3>建议补充的角色</h3>
                  <p>{draft.analysis?.gaps.join("、")}</p>
                </div>
                {draft.positions.map((p) => (
                  <PositionCard key={p.id} position={p} />
                ))}
              </>
            ) : (
              <>
                <h3>
                  {draft.name} · {draft.competitionName}
                </h3>
                <p>{draft.intro}</p>
                <p className="muted">
                  核对招募岗位后发布。无需招募的岗位填
                  0；招募人数合计不能超过队伍剩余名额。
                </p>
                <PositionEditor positions={draft.positions} />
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
                onClick={() => {
                  setManageId(t.id);
                  setManageAI(false);
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
        ) : (
          <Empty>{joined ? "你还没有加入队伍" : "你还没有创建队伍"}</Empty>
        )}
        {team && (
          <div className="card">
            <div className="row">
              <h2>{team.name}</h2>
              <a className="text-link" href={`#/teams/${team.id}`}>
                查看队伍
              </a>
            </div>
            <h3>
              团队成员 · {team.memberCount}/{team.target}
            </h3>
            {memberList(team)}
            {team.captainId === user.id ? (
              <>
                <div className="tabs">
                  <button onClick={() => setManageAI(false)}>
                    队伍信息与招募岗位
                  </button>
                  <button onClick={() => setManageAI(true)}>
                    AI 诊断与人才推荐
                  </button>
                  <a className="button" href="#/messages">
                    审核加入申请
                  </a>
                </div>
                {manageAI ? (
                  <>
                    <div className="ai-banner">
                      <h3>团队能力诊断{data.demo ? " · 模拟结果" : ""}</h3>
                      <p>
                        已有能力：
                        {team.members
                          .flatMap(
                            (m) =>
                              person(m.userId)?.profile.skills.map(
                                (s) => s.name,
                              ) || [],
                          )
                          .join("、")}
                      </p>
                      <p>
                        待招募岗位：
                        {team.positions
                          .filter((p) => p.count > 0)
                          .map((p) => p.role)
                          .join("、") || "当前没有待招募岗位"}
                      </p>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={refresh}
                      >
                        重新匹配
                      </button>
                    </div>
                    <div className="grid two">
                      {Object.entries(data.matches)
                        .sort((a, b) => b[1].score - a[1].score)
                        .map(([id, m]) => {
                          const p = person(id);
                          return (
                            p && (
                              <article className="card" key={id}>
                                <div className="person">
                                  <span className="avatar">
                                    {p.profile.name[0]}
                                  </span>
                                  <div>
                                    <h3>{p.profile.name}</h3>
                                    <p className="muted">
                                      {p.profile.school} · {p.profile.grade}
                                    </p>
                                  </div>
                                </div>
                                <div className="tags">
                                  {p.profile.skills.map((s) => (
                                    <span key={s.name} className="tag">
                                      {s.name} · {s.level}
                                    </span>
                                  ))}
                                </div>
                                <Score
                                  match={m}
                                  team={team}
                                  profile={p.profile}
                                />
                                <a
                                  className="button secondary"
                                  href={`#/talent/${id}`}
                                >
                                  查看档案
                                </a>
                              </article>
                            )
                          );
                        })}
                    </div>
                  </>
                ) : (
                  <form
                    id="team-edit"
                    key={team.id + revision}
                    onSubmit={onForm(async (f) => {
                      await command("updateTeam", {
                        id: team.id,
                        patch: {
                          ...Object.fromEntries(f),
                          target: Number(f.get("target")),
                          hours: Number(f.get("hours")),
                          positions: positionsFrom(f, team.positions),
                        } as Partial<Team>,
                      });
                      refresh();
                      setNotice("修改已保存");
                    })}
                  >
                    {commonFields(team)}
                    <Select
                      label="招募状态"
                      name="status"
                      list={["招募中", "暂停招募", "已结束"]}
                      value={team.status}
                    />
                    <h3>招募岗位管理</h3>
                    <PositionEditor positions={team.positions} />
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await command("updateTeam", {
                            id: team.id,
                            patch: {
                              positions: [
                                ...team.positions,
                                {
                                  id: crypto.randomUUID(),
                                  role: roles[0],
                                  skills: ["JavaScript"],
                                  count: 0,
                                },
                              ],
                            },
                          });
                          refresh();
                        })
                      }
                    >
                      添加岗位
                    </button>
                    <button className="primary" disabled={busy}>
                      保存修改
                    </button>
                  </form>
                )}
              </>
            ) : (
              <p className="muted">队伍信息由队长管理。</p>
            )}
          </div>
        )}
      </>
    );
  } else if (path.startsWith("/talent/")) {
    const p = person(path.split("/")[2]);
    content = !user ? (
      <LoginRequired />
    ) : !p ? (
      <Empty>人才不存在</Empty>
    ) : (
      <>
        <Title name="个人能力档案">
          <button
            className="primary"
            onClick={() => openRequest("invitation", p.id)}
          >
            邀请组队
          </button>
        </Title>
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
              <article className="card request-card" key={r.id}>
                <div className="row">
                  <h3>
                    {p?.profile.name || "成员"} ·{" "}
                    {type === "application" ? "加入申请" : "组队邀请"}
                  </h3>
                  <div className="request-badges">
                    <span className="status">{r.status}</span>
                  </div>
                </div>
                <p>
                  <a className="text-link" href={`#/teams/${r.teamId}`}>
                    {t?.name || "队伍不可用"}
                  </a>{" "}
                  ·{" "}
                  {t?.positions.find((p) => p.id === r.positionId)?.role ||
                    "岗位已调整"}
                </p>
                <p>{r.message}</p>
                <p className="muted">
                  {new Date(r.createdAt).toLocaleString("zh-CN")}
                </p>
                <div className="actions">
                  <a
                    className="button secondary"
                    href={`#/talent/${p?.id || ""}`}
                  >
                    查看档案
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
                </div>
              </article>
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
  const nav = [
    ["/", "首页"],
    ["/teams", "队伍广场"],
    ["/my-teams", "我的队伍"],
    ["/messages", "消息中心"],
    ["/profile", "个人档案"],
  ];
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
          {subpage && (
            <button
              className="back icon"
              aria-label="返回"
              onClick={() => {
                location.hash = path.startsWith("/talent/")
                  ? "/my-teams"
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
          <a className="logo" href="#/" aria-label="teamup">
            <span aria-hidden="true">t</span>teamup
          </a>
          <div className="header-account">
            {user ? (
              <>
                {data?.demo && (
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
        <nav className="tabbar" aria-label="主导航">
          {nav.map(([url, label], i) => (
            <a
              href={`#${url}`}
              key={url}
              className={
                path === url || (url === "/teams" && path.startsWith("/teams/"))
                  ? "active"
                  : ""
              }
              aria-current={path === url ? "page" : undefined}
            >
              <span className="nav-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={icons[i]} />
                </svg>
                {url === "/messages" && unread > 0 && (
                  <b className="badge" title={`${unread} 条未读消息`}>
                    {unread > 99 ? "99+" : unread}
                  </b>
                )}
              </span>
              <span>{label}</span>
            </a>
          ))}
        </nav>
      </div>
      <div id="modal">
        {(request || confirm) && (
          <div className="overlay">
            <section
              ref={dialog}
              className="dialog"
              role="dialog"
              aria-modal="true"
              aria-label={
                confirm
                  ? "确认处理请求"
                  : request?.type === "application"
                    ? "申请加入"
                    : "组队邀请"
              }
            >
              {request ? (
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
        const list = s.teams.filter(
          (t) =>
            (request.type === "application" || t.captainId === s.user?.id) &&
            t.status === "招募中" &&
            t.positions.some((p) => p.count > 0),
        );
        setTeams(list);
        setTeamId(list[0]?.id || "");
        setError("");
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [request, retry]);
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
        <Empty>你还没有可邀请成员的队伍，请先创建队伍或开放招募岗位</Empty>
      ) : (
        <>
          <label>
            队伍
            <select
              name="teamId"
              id="request-team"
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            招募岗位
            <select
              name="positionId"
              id="request-position"
              key={teamId}
              required
            >
              {teams
                .find((t) => t.id === teamId)
                ?.positions.filter((p) => p.count > 0)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.role} · 剩余 {p.count} 人
                  </option>
                ))}
            </select>
          </label>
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
