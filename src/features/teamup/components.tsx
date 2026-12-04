import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { ReactNode, InputHTMLAttributes } from "react";
import type {
  Team,
  Position,
  PublicProfile,
  Profile,
  Match,
  Person,
  Skill,
  TeamRequest,
} from "./types";
import {
  capacityHint,
  positionMaxFor,
  toPositionCount,
  validatePositionCapacity,
} from "./services/position-capacity";
export const categories = ["科技创新", "商业创业", "设计创意", "数据科学"];
export const roles = ["前端开发", "算法开发", "产品设计", "商业策划"];
export const goals = ["冲击国奖", "积累经验", "作品落地"];
const glyphs: Record<string, string> = {
  chevron: "m6 9 6 6 6-6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  diagonal: "M6 18 18 6M6 6h12v12",
  plus: "M12 5v14M5 12h14",
  spark: "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z",
  people:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  home: "m3 10 9-7 9 7v10h-7v-6h-4v6H3Z",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  message:
    "M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z",
  person: "M20 21v-2a7 7 0 0 0-14 0v2M13 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  school: "m3 8 9-5 9 5-9 5-9-5m4 3v6c3 3 7 3 10 0v-6M21 8v7",
  clock: "M12 8v4l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  flag: "M5 21V3m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0",
  code: "m8 7-5 5 5 5m8-10 5 5-5 5m-3-12-2 20",
  briefcase: "M8 6V3h8v3M3 7h18v14H3ZM3 12c6 4 12 4 18 0M10 13h4",
  check: "m5 12 4 4L19 6",
  mail: "M3 5h18v14H3Zm0 1 9 7 9-7",
  lock: "M6 10h12v11H6ZM8 10V6a4 4 0 0 1 8 0v4",
  calendar: "M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18",
  search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  filter: "M4 6h16M7 12h10m-7 6h4",
  book: "M4 3h13a3 3 0 0 1 3 3v15H7a3 3 0 0 1-3-3Zm0 14h16",
  award: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12m-4-1L6 22l6-3 6 3-2-8",
  link: "m10 13 4-4M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 1 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0",
  shield: "m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z",
  leaf: "M20 3c-1 10-3 17-10 17a7 7 0 0 1-7-7C3 6 10 4 20 3ZM3 21l11-11",
};
export function Icon({
  name,
  size = 20,
  className = "",
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={`ui-icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={glyphs[name] || glyphs.spark} />
    </svg>
  );
}
export function Field({
  label,
  name,
  value = "",
  ...props
}: {
  label: string;
  name: string;
  value?: string | number;
} & InputHTMLAttributes<HTMLInputElement>) {
  const icon =
    props.type === "email"
      ? "mail"
      : props.type === "password"
        ? "lock"
        : props.type === "date"
          ? "calendar"
          : props.type === "number"
            ? "clock"
            : undefined;
  return (
    <label className="field-label">
      {label}
      <span className={`field-control ${icon ? "has-icon" : ""}`}>
        {icon && <Icon name={icon} size={18} />}
        <input name={name} defaultValue={value} {...props} />
      </span>
    </label>
  );
}
export function Select({
  label,
  name,
  list,
  value,
}: {
  label: string;
  name: string;
  list: string[];
  value?: string;
}) {
  return (
    <label className="field-label">
      {label}
      <select name={name} defaultValue={value}>
        {list.map((x) => (
          <option key={x} value={x === "全部" ? "" : x}>
            {x}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Title({
  name,
  description,
  children,
}: {
  name: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div className="title-copy">
        <h1>{name}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children && <div className="title-action">{children}</div>}
    </div>
  );
}
export function Disclosure({
  title,
  meta,
  icon = "book",
  children,
  open = false,
}: {
  title: string;
  meta?: string;
  icon?: string;
  children: ReactNode;
  open?: boolean;
}) {
  const [expanded, setExpanded] = useState(open);
  const root = useRef<HTMLDetailsElement>(null);
  const revealOnExpand = useRef(false);
  useEffect(() => {
    if (!expanded || !revealOnExpand.current) return;
    revealOnExpand.current = false;
    const frame = requestAnimationFrame(() => {
      const summary = root.current?.querySelector("summary");
      const container = root.current?.closest("main");
      if (!summary || !container) return;
      // Wait for the expanded grid layout, then reveal the heading and content
      // inside the app's scroll area without moving the surrounding page.
      const top = container.scrollTop + summary.getBoundingClientRect().top
        - container.getBoundingClientRect().top - 12;
      container.scrollTo({ top: Math.max(0, top), behavior: "auto" });
    });
    return () => cancelAnimationFrame(frame);
  }, [expanded]);
  const collapse = () => {
    setExpanded(false);
    const summary = root.current?.querySelector("summary");
    summary?.focus({ preventScroll: true });
    summary?.scrollIntoView({ block: "nearest" });
  };
  return (
    <details className="info-disclosure" ref={root} open={expanded}>
      <summary onClick={(event) => { event.preventDefault(); revealOnExpand.current = !expanded; setExpanded((value) => !value); }}>
        <span className="disclosure-icon">
          <Icon name={icon} size={18} />
        </span>
        <span className="disclosure-title">
          {title}
          {meta && <small>{meta}</small>}
        </span>
        <span className="disclosure-toggle">
          <span className="when-closed">展开</span>
          <span className="when-open">收起</span>
          <Icon name="chevron" size={16} />
        </span>
      </summary>
      <div className="disclosure-body">{children}
        {expanded && <button type="button" className="disclosure-collapse" onClick={collapse}>收起{title}<Icon name="chevron" size={14} /></button>}
      </div>
    </details>
  );
}
export function FormSection({ title, icon = "book", children }: { title: string; icon?: string; children: ReactNode }) {
  return <section className="form-section">
    <div className="form-section-heading"><span><Icon name={icon} size={18} /></span><h2>{title}</h2></div>
    {children}
  </section>;
}
export function Empty({ children = "暂无相关内容" }: { children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-symbol">
        <Icon name="people" size={27} />
      </span>
      <h3>{children}</h3>
    </div>
  );
}
export function LoginRequired() {
  return (
    <section className="empty login-required" aria-label="登录提示">
      <span className="empty-symbol"><Icon name="people" size={27} /></span>
      <h3>请登录后继续</h3>
      <a className="button primary" href="#/auth">前往登录</a>
    </section>
  );
}
export function MemberAvatar({
  profile,
  name,
  role,
  captain = false,
  small = false,
}: {
  profile?: PublicProfile;
  name?: string;
  role?: string;
  captain?: boolean;
  small?: boolean;
}) {
  const label = profile?.name || name || role || "成员";
  return (
    <span
      className={`member-avatar ${small ? "is-small" : ""}`}
      title={label}
      data-tone={label.charCodeAt(0) % 4}
    >
      {profile?.avatar && /^https?:\/\//.test(profile.avatar) ? (
        <Image
          src={profile.avatar}
          width={56}
          height={56}
          alt={label}
          unoptimized
        />
      ) : (
        <span>{label.slice(0, 1)}</span>
      )}
      {captain && (
        <span className="captain-mark" title="队长">
          <Icon name="flag" size={9} />
        </span>
      )}
    </span>
  );
}
export function AvatarGroup({
  team,
  people = [],
}: {
  team: Team;
  people?: Person[];
}) {
  return (
    <div className="member-composition">
      <div className="avatar-group" aria-label={`${team.memberCount} 位成员`}>
        {team.members.length
          ? team.members
              .slice(0, 4)
              .map((m) => (
                <MemberAvatar
                  key={m.userId}
                  profile={people.find((p) => p.id === m.userId)?.profile}
                  role={m.role}
                  captain={m.userId === team.captainId}
                  small
                />
              ))
          : Array.from({ length: Math.min(team.memberCount, 3) }, (_, i) => (
              <span key={i} className="anonymous-avatar">
                <Icon name="person" size={15} />
              </span>
            ))}
      </div>
      <span>
        <b>{team.memberCount}</b> / {team.target} 位成员
      </span>
    </div>
  );
}
export function SkillTag({
  skill,
  subtle = false,
}: {
  skill: string | Skill;
  subtle?: boolean;
}) {
  const s = typeof skill === "string" ? { name: skill } : skill;
  return (
    <span className={`tag skill-tag ${subtle ? "subtle" : ""}`}>
      <span className="skill-dot" />
      {s.name}
      {"level" in s && <small>{s.level}</small>}
    </span>
  );
}
export function PositionCard({ position: p }: { position: Position }) {
  return (
    <div
      className={`position ${p.count === 0 ? "is-full" : ""}`}
      data-tone={roleTone(p.role)}
    >
      <div className="position-heading">
        <span className="position-icon">
          <Icon
            name={
              p.role.includes("开发")
                ? "code"
                : p.role.includes("策划")
                  ? "briefcase"
                  : "spark"
            }
          />
        </span>
        <div>
          <h3>{p.role}</h3>
          <span className="position-caption">
            {p.count > 0 ? "寻找一起完成作品的伙伴" : "当前岗位暂无空缺"}
          </span>
        </div>
        <strong>
          <b>{p.count}</b>
          <span>剩余名额</span>
        </strong>
      </div>
      <div className="tags">
        {p.skills.map((s) => (
          <SkillTag key={s} skill={s} subtle />
        ))}
      </div>
      <div className="vacancy-track" aria-label={`剩余 ${p.count} 人`}>
        {Array.from({ length: Math.min(p.count, 8) }, (_, i) => (
          <span key={i} />
        ))}
        <small>{p.count > 0 ? `剩余 ${p.count} 人` : "名额已满"}</small>
      </div>
    </div>
  );
}
export function AIInsight({
  title,
  demo,
  children,
  className = "",
}: {
  title: string;
  demo?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`ai-insight ${className}`}>
      <div className="insight-heading">
        <span className="insight-symbol">
          <Icon name="spark" />
        </span>
        <div>
          <h3>{title}</h3>
        </div>
        {demo && <span className="demo-label">模拟结果</span>}
      </div>
      {children}
    </section>
  );
}
export function MatchScore({ match: m }: { match: Match }) {
  return <div className="match-summary">
    <span className="match-percentage" aria-label={`综合匹配度 ${m.score}%`}>{m.score}<small>%</small></span>
    <div className="match-summary-copy"><strong>综合匹配度</strong><span>推荐岗位 · {m.role}</span></div>
    {m.demo && <span className="demo-label">模拟结果</span>}
  </div>;
}
export function Score({
  match: m,
  team,
  profile,
  need,
}: {
  match: Match;
  team?: Team;
  profile?: PublicProfile;
  need?: string;
}) {
  const known = profile?.skills.map((s) => s.name) || [];
  const overlap = (p: Position) => p.skills.filter((s) => known.includes(s));
  const position = team?.positions
    .filter((p) => p.count > 0 && p.role === m.role)
    .sort(
      (a, b) =>
        overlap(b).length / Math.max(1, b.skills.length) -
        overlap(a).length / Math.max(1, a.skills.length),
    )[0];
  return (
    <section className="match-panel">
      <MatchScore match={m} />
      <Disclosure title="匹配分析" icon="spark">
        <h4 className="analysis-section-title">匹配维度</h4>
        <div className="match-dimensions">
          {Object.entries(m.dimensions).map(([label, value]) => <div key={label}>
            <span>{label}<b>{value}%</b></span>
            <progress aria-label={label} max="100" value={value} />
          </div>)}
        </div>
        <h4 className="analysis-section-title">推荐依据</h4>
        <dl className="match-analysis-facts">
          <div><dt>推荐岗位</dt><dd>{m.role}</dd></div>
          <div><dt>岗位要求</dt><dd>{position?.skills.join("、") || "暂无空缺岗位"}</dd></div>
          <div><dt>符合的技能</dt><dd>{position ? overlap(position).join("、") || "尚无匹配技能" : "暂无"}</dd></div>
          {need && <div><dt>补充需求</dt><dd>{need}</dd></div>}
          {!m.demo && <div><dt>匹配依据</dt><dd>{m.reason}</dd></div>}
        </dl>
        <div className="match-risk"><Icon name="shield" size={16} /><div><strong>需双方确认</strong><p>{m.risk}</p></div></div>
      </Disclosure>
    </section>
  );
}

function roleTone(role: string) {
  return role.includes("前端")
    ? "blue"
    : role.includes("算法")
      ? "violet"
      : role.includes("设计")
        ? "orange"
        : "teal";
}
export function RecruitmentTile({ position: p }: { position: Position }) {
  return (
    <div className="recruitment-tile" data-tone={roleTone(p.role)}>
      <div className="slot-heading">
        <h5>{p.role}</h5>
      </div>
      <div className="slot-vacancy">
        <span>剩余</span>
        <strong>{p.count}</strong>
        <span>人</span>
      </div>
      <div className="tags slot-skills" aria-label="技能要求">
        {p.skills.map((skill) => (
          <SkillTag key={skill} skill={skill} subtle />
        ))}
      </div>
    </div>
  );
}
export function TeamCard({
  team: t,
  match,
  viewer,
  need,
  people = [],
}: {
  team: Team;
  match?: Match;
  viewer?: PublicProfile;
  need?: string;
  people?: Person[];
}) {
  const vacancies = t.positions.filter((p) => p.count > 0);
  return (
    <article className="card team-card" data-category={t.competition.category}>
      <div className="team-card-top">
        <span className="team-category">
          <Icon name="flag" size={14} />
          {t.competition.category}
        </span>
        <span className="status" data-status={t.status}>
          {t.status}
        </span>
      </div>
      <p className="competition">{t.competition.name}</p>
      <h3>
        <a href={`#/teams/${t.id}`}>{t.name}</a>
      </h3>
      <div className="team-quick-facts">
      <div className="vacancy-summary">
        <strong>{vacancies.reduce((n, p) => n + p.count, 0)}</strong>
        <span>个招募名额</span>
      </div>
      <div className="role-preview" aria-label="正在招募的岗位">
        {vacancies.slice(0, 2).map((p) => <span key={p.id}>{p.role}</span>)}
        {!vacancies.length && <span>暂无开放岗位</span>}
      </div>
      </div>
      <Disclosure title="岗位要求" icon="people">
        <p className="description">{t.intro}</p>
        <section className="team-recruiting">
          <div className="recruiting-heading">
            <h4>招募岗位</h4>
            <span>{vacancies.length} 个岗位</span>
          </div>
          <div className="recruitment-grid">
            {vacancies.map((p) => (
              <RecruitmentTile key={p.id} position={p} />
            ))}
          </div>
        </section>
        <section className="team-existing">
          <h4>已有角色</h4>
          <div className="tags">
            {t.roleSummary.map((r) => (
              <span key={r} className="role-chip">
                {r}
              </span>
            ))}
          </div>
        </section>
        <div className="team-card-meta">
          <span className="team-goal">
            <Icon name="flag" size={14} />
            {t.goal}
          </span>
        </div>
      </Disclosure>
      {match && <Score match={match} team={t} profile={viewer} need={need} />}
      <footer>
        <div className="team-roster">
          <AvatarGroup team={t} people={people} />
          <progress
            max={t.target}
            value={t.memberCount}
            aria-label="队伍成员人数"
          />
        </div>
        <a className="button primary" href={`#/teams/${t.id}`}>
          查看队伍
        </a>
      </footer>
    </article>
  );
}
export function TalentCard({
  person: p,
  team,
  match,
}: {
  person: Person;
  team?: Team;
  match?: Match;
}) {
  return (
    <article className="card talent-card">
      <div className="talent-heading">
        <MemberAvatar profile={p.profile} />
        <div>
          <h3>{p.profile.name}</h3>
          <p>
            <Icon name="school" size={14} />
            {p.profile.school} · {p.profile.grade}
          </p>
          <small>{p.profile.major}</small>
        </div>
        <a
          className="round-link"
          href={`#/talent/${p.id}`}
          aria-label={`查看${p.profile.name}的档案`}
        >
          <Icon name="diagonal" size={18} />
        </a>
      </div>
      <div className="tags">
        {p.profile.skills.length ? (
          p.profile.skills
            .slice(0, 3)
            .map((s) => <SkillTag key={s.name} skill={s} />)
        ) : (
          <span className="muted">暂未填写技能</span>
        )}
      </div>
      {p.profile.skills.length > 3 && (
        <Disclosure
          title="更多技能"
          meta={`另有 ${p.profile.skills.length - 3} 项`}
          icon="code"
        >
          <div className="tags">
            {p.profile.skills.slice(3).map((s) => (
              <SkillTag key={s.name} skill={s} />
            ))}
          </div>
        </Disclosure>
      )}
      {match && <Score match={match} team={team} profile={p.profile} />}
      <a className="button secondary full" href={`#/talent/${p.id}`}>
        查看档案
        <Icon name="arrow" size={17} />
      </a>
    </article>
  );
}
export function ProfileView({
  profile: p,
}: {
  profile: PublicProfile | Profile;
}) {
  const prefs = "hours" in p ? p : null;
  return (
    <>
      <div className="profile-head">
        <div className="profile-topline">
          <Icon name="school" />
        </div>
        <div className="profile-identity">
          <MemberAvatar profile={p} />
          <div>
            <h2>{p.name}</h2>
            <p>
              {p.school} · {p.grade}
            </p>
            <span className="profile-major">{p.major}</span>
          </div>
        </div>
        <p className="profile-bio">{p.bio}</p>
        <div className="profile-stats">
          <span>
            已填写 {p.skills.length} 项技能
          </span>
        </div>
      </div>
      <div className="detail-grid">
        <section className="profile-section">
          <div className="section-heading">
            <div>
              <h3>能力与工具</h3>
            </div>
            <Icon name="code" />
          </div>
          <div className="skill-matrix">
            {p.skills.map((s) => (
              <div className="skill-cell" key={s.name} data-level={s.level}>
                <div>
                  <b>{s.name}</b>
                  <span>{s.level}</span>
                </div>
                <div
                  className="skill-level"
                  data-level={s.level}
                  aria-label={`${s.name}：${s.level}`}
                >
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            ))}
          </div>
          <p className="tools-line">擅长工具：{p.tools}</p>
          <Disclosure
            title="经历与作品"
            meta="参赛经历 · 获奖 · 作品集"
            icon="award"
          >
            <div className="experience-item">
              <Icon name="book" />
              <div>
                <h3>参赛经历</h3>
                <p>{p.experience || "未填写"}</p>
              </div>
            </div>
            <div className="experience-item">
              <Icon name="award" />
              <div>
                <h3>获奖经历</h3>
                <p>{p.awards || "未填写"}</p>
              </div>
            </div>
            <div className="experience-item">
              <Icon name="link" />
              <div>
                <h3>作品集</h3>
                {/^https?:\/\//.test(p.portfolio) ? (
                  <a
                    className="text-link"
                    href={p.portfolio}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    查看作品集
                    <Icon name="diagonal" size={14} />
                  </a>
                ) : (
                  "未填写"
                )}
              </div>
            </div>
          </Disclosure>
        </section>
        {prefs && (
          <section className="profile-section preferences-section">
            <Disclosure
              title="私密参赛意向"
              meta={`${prefs.role} · 每周 ${prefs.hours} 小时`}
              icon="shield"
            >
              <div className="section-heading">
                <div>
                  <h3>参赛意向</h3>
                </div>
                <Icon name="flag" />
              </div>
              <p>感兴趣的比赛：{prefs.interests}</p>
              <div className="preference-grid">
                <span>
                  比赛类别<b>{prefs.category}</b>
                </span>
                <span>
                  意向角色<b>{prefs.role}</b>
                </span>
                <span>
                  每周投入<b>{prefs.hours} 小时</b>
                </span>
                <span>
                  参赛目标<b>{prefs.goal}</b>
                </span>
              </div>
              <p>
                跨校组队：{prefs.cross ? "接受" : "不接受"} · 协作方式：
                {prefs.collaborationModes?.length
                  ? prefs.collaborationModes.join("、")
                  : "未设置"}
              </p>
              <p>接收邀请：{prefs.invitations ? "愿意" : "暂不接收"}</p>
            </Disclosure>
          </section>
        )}
      </div>
    </>
  );
}
export function StepProgress({
  steps,
  current,
}: {
  steps: string[];
  current: number;
}) {
  return (
    <div className="step-progress">
      <div className="step-summary">
        <span>创建你的队伍</span>
        <b>
          {String(current + 1).padStart(2, "0")}
          <small> / {String(steps.length).padStart(2, "0")}</small>
        </b>
      </div>
      <ol className="stepper">
        {steps.map((s, i) => (
          <li
            key={s}
            className={i === current ? "active" : i < current ? "complete" : ""}
            aria-current={i === current ? "step" : undefined}
          >
            <b>{i < current ? <Icon name="check" size={12} /> : i + 1}</b>
            <small>{s}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
export function MessageCard({
  request: r,
  person: p,
  team: t,
  type,
  children,
  profileHref,
}: {
  request: TeamRequest;
  person?: Person;
  team?: Team;
  type: "application" | "invitation";
  children: ReactNode;
  /**
   * Falls back to the person id, so callers that only have the summary still
   * produce a working link instead of an empty `#/talent/` route.
   */
  profileHref?: string;
}) {
  const href = profileHref || `#/talent/${encodeURIComponent(p?.id || "")}`;
  return (
    <article className="card request-card" data-state={r.status}>
      <div className="message-heading">
        <a
          className="message-profile-avatar"
          href={href}
          aria-label={`查看${p?.profile.name || "对方"}的档案`}
        >
          <MemberAvatar profile={p?.profile} name="成员" small />
        </a>
        <div>
          <h3>
            <a className="message-profile-name" href={href}>
              {p?.profile.name || "成员"}
            </a>{" "}
            · {type === "application" ? "加入申请" : "组队邀请"}
          </h3>
          <time>{new Date(r.createdAt).toLocaleString("zh-CN")}</time>
        </div>
        <span className="status" data-status={r.status}>
          {r.status}
        </span>
      </div>
      <div className="message-context">
        <Icon name="people" size={15} />
        <a className="text-link" href={`#/teams/${r.teamId}`}>
          {t?.name || "队伍不可用"}
        </a>
        <span>
          {t?.positions.find((p) => p.id === r.positionId)?.role ||
            "岗位已调整"}
        </span>
      </div>
      <Disclosure
        title={type === "application" ? "申请附言" : "邀请说明"}
        meta={
          r.message
            ? r.message.slice(0, 24) + (r.message.length > 24 ? "…" : "")
            : "未填写附言"
        }
        icon="message"
      >
        <p className="message-quote">{r.message || "未填写附言"}</p>
      </Disclosure>
      <div className="actions">{children}</div>
    </article>
  );
}
export function BottomNavigation({
  path,
  unread,
}: {
  path: string;
  unread: number;
}) {
  const nav = [
    ["/", "首页", "home"],
    ["/teams", "队伍广场", "grid"],
    ["/my-teams", "我的队伍", "people"],
    ["/messages", "消息中心", "message"],
    ["/profile", "个人档案", "person"],
  ];
  return (
    <nav className="tabbar" aria-label="主导航">
      {nav.map(([url, label, icon]) => {
        const active =
          path === url || (url === "/teams" && path.startsWith("/teams/"));
        return (
          <a
            key={url}
            href={`#${url}`}
            className={active ? "active" : ""}
            aria-current={active ? "page" : undefined}
          >
            <span className="nav-icon">
              <Icon name={icon} size={21} />
              {url === "/messages" && unread > 0 && (
                <b className="badge" title={`${unread} 条未读消息`}>
                  {unread > 99 ? "99+" : unread}
                </b>
              )}
            </span>
            <span>{label}</span>
          </a>
        );
      })}
    </nav>
  );
}
/**
 * Interactive, multi-position editor.
 *
 * Every row owns its role / skills / headcount. Row limits are recomputed from
 * `target - 1 - (all other rows)` on every change, so there is no per-position
 * cap and no artificial limit on the number of rows. Nothing is truncated:
 * an over-capacity list stays visible and is reported inline.
 */
export function PositionEditor({
  positions,
  target,
  requireOpenPosition = true,
}: {
  positions: Position[];
  target: number;
  /** Existing teams may legitimately have no open seats left. */
  requireOpenPosition?: boolean;
}) {
  const [items, setItems] = useState<Position[]>(() =>
    positions.map((p) => ({
      ...p,
      count: toPositionCount(p.count ?? p.totalCount),
    })),
  );
  const [liveTarget, setLiveTarget] = useState(target);
  const root = useRef<HTMLDivElement>(null);

  // The target field lives on the parent form. Follow it live so lowering the
  // team size immediately recalculates every position's available seats.
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const syncTarget = (event: Event) => {
      const el = event.target as HTMLInputElement | null;
      if (el?.name !== "target") return;
      const next = Number(el.value);
      setLiveTarget(Number.isFinite(next) ? next : 0);
    };
    form.addEventListener("input", syncTarget);
    form.addEventListener("change", syncTarget);
    return () => {
      form.removeEventListener("input", syncTarget);
      form.removeEventListener("change", syncTarget);
    };
  }, []);

  const update = (index: number, patch: Partial<Position>) =>
    setItems((prev) =>
      prev.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    );

  const add = () =>
    setItems((prev) => [
      ...prev,
      {
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `position-${Date.now()}-${prev.length}`,
        role: roles[0],
        skills: [],
        totalCount: 0,
        count: 0,
      },
    ]);

  const remove = (index: number) =>
    setItems((prev) => prev.filter((_, i) => i !== index));

  const error = validatePositionCapacity(items, liveTarget, {
    requireOpenPosition,
  });

  return (
    <div className="position-editor" ref={root}>
      <input type="hidden" name="position_count" value={items.length} />
      {items.map((p, i) => {
        const max = positionMaxFor(items, i, liveTarget);
        const roleList = roles.includes(p.role) ? roles : [p.role, ...roles];
        return (
          <div className="position-edit" key={p.id}>
            <div className="position-edit-heading"><span><Icon name="briefcase" size={17} /></span><strong>招募岗位</strong></div>
            <input type="hidden" name={`position_id_${i}`} value={p.id} />
            <Select
              label="岗位"
              name={`role_${i}`}
              list={roleList}
              value={p.role}
            />
            <Field
              label="技能要求（用逗号分隔）"
              name={`skills_${i}`}
              value={p.skills.join(",")}
              required
            />
            <label className="count-field">
              招募人数
              <input
                name={`count_${i}`}
                type="number"
                min="0"
                step="1"
                // Keep the native maximum in the normal case; when the user
                // typed too many, leave validation to the explicit error below.
                max={p.count <= max ? max : undefined}
                value={p.count}
                required
                onChange={(e) => {
                  const raw = e.target.value;
                  const next = Number(raw);
                  update(i, {
                    count:
                      raw === "" || !Number.isFinite(next) || next < 0
                        ? 0
                        : Math.trunc(next),
                  });
                }}
              />
              <small>最多 {max} 人</small>
            </label>
            {p.count > max && (
              <span className="field-error">该岗位最多可填 {max} 人</span>
            )}
            <button
              type="button"
              className="remove-position"
              onClick={() => remove(i)}
            >
              删除岗位
            </button>
          </div>
        );
      })}
      <div className="position-editor-actions">
        <button type="button" className="secondary" onClick={add}>
          添加岗位
        </button>
      </div>
      <p className={`capacity-hint${error ? " over" : ""}`} role="status">
        {capacityHint(items, liveTarget)}
      </p>
      {error && (
        <p className="capacity-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
