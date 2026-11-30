import Image from "next/image";
import type { ReactNode, InputHTMLAttributes } from "react";
import type { Team, Position, PublicProfile, Profile, Match } from "./types";
export const categories = ["科技创新", "商业创业", "设计创意", "数据科学"];
export const roles = ["前端开发", "算法开发", "产品设计", "商业策划"];
export const goals = ["冲击国奖", "积累经验", "作品落地"];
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
  return (
    <label>
      {label}
      <input name={name} defaultValue={value} {...props} />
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
    <label>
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
      <div>
        <h1>{name}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}
export function Empty({ children = "暂无相关内容" }: { children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{children}</h3>
    </div>
  );
}
export function LoginRequired() {
  return (
    <>
      <Empty>请登录后继续</Empty>
      <a className="button primary" href="#/auth">
        前往登录
      </a>
    </>
  );
}
export function PositionCard({ position: p }: { position: Position }) {
  return (
    <div className="position">
      <div>
        <h3>{p.role}</h3>
        <div className="tags">
          {p.skills.map((s) => (
            <span key={s} className="tag">
              {s}
            </span>
          ))}
        </div>
      </div>
      <strong>剩余 {p.count} 人</strong>
    </div>
  );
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
    <>
      <div className="match">
        <strong>
          {m.score}
          <small>% 综合匹配度</small>
        </strong>
        <div className="dimensions">
          {Object.entries(m.dimensions).map(([k, v]) => (
            <label key={k}>
              {k}
              <b>{v}%</b>
              <progress max="100" value={v} />
            </label>
          ))}
        </div>
      </div>
      <div className="ai-reason">
        <span className="eyebrow">AI 匹配{m.demo ? " · 模拟结果" : ""}</span>
        <dl className="match-facts">
          <div>
            <dt>推荐岗位</dt>
            <dd>{m.role}</dd>
          </div>
          <div>
            <dt>岗位要求</dt>
            <dd>{position?.skills.join("、") || "暂无空缺岗位"}</dd>
          </div>
          <div>
            <dt>符合的技能</dt>
            <dd>
              {position
                ? overlap(position).join("、") || "尚无匹配技能"
                : "暂无"}
            </dd>
          </div>
          {need && (
            <div>
              <dt>补充需求</dt>
              <dd>{need}</dd>
            </div>
          )}
          {!m.demo && (
            <div>
              <dt>匹配依据</dt>
              <dd>{m.reason}</dd>
            </div>
          )}
          <div>
            <dt>需确认</dt>
            <dd>{m.risk}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}
export function TeamCard({
  team: t,
  match,
  viewer,
  need,
}: {
  team: Team;
  match?: Match;
  viewer?: PublicProfile;
  need?: string;
}) {
  return (
    <article className="card team-card">
      <div className="row">
        <span className="tag role">{t.competition.category}</span>
        <span className="status">{t.status}</span>
      </div>
      <p className="muted competition">{t.competition.name}</p>
      <h3>
        <a href={`#/teams/${t.id}`}>{t.name}</a>
      </h3>
      <p className="description">{t.intro}</p>
      <section className="team-existing">
        <h4>已有角色</h4>
        <div className="tags">
          {t.roleSummary.map((r) => (
            <span key={r} className="tag role">
              {r}
            </span>
          ))}
        </div>
      </section>
      <section className="team-recruiting">
        <h4>正在招募</h4>
        {t.positions
          .filter((p) => p.count > 0)
          .map((p) => (
            <div className="recruit-row" key={p.id}>
              <div className="row">
                <span className="tag role">{p.role}</span>
                <span className="vacancy">剩余 {p.count} 人</span>
              </div>
              <div className="recruit-skills">
                <span>技能要求</span>
                <div className="tags">
                  {p.skills.map((s) => (
                    <span className="tag" key={s}>
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
      </section>
      {match && <Score match={match} team={t} profile={viewer} need={need} />}
      <footer>
        <span>
          {t.memberCount} / {t.target} 人 <i>·</i> {t.goal}
        </span>
        <a className="text-link" href={`#/teams/${t.id}`}>
          查看队伍
        </a>
      </footer>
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
        <span className="avatar big">
          {p.avatar && /^https?:\/\//.test(p.avatar) ? (
            <Image
              src={p.avatar}
              width={60}
              height={60}
              alt="头像"
              unoptimized
            />
          ) : (
            p.name[0]
          )}
        </span>
        <div>
          <h2>{p.name}</h2>
          <p>
            {p.school} · {p.major} · {p.grade}
          </p>
          <p className="muted">{p.bio}</p>
        </div>
      </div>
      <div className="detail-grid">
        <section>
          <h3>能力与工具</h3>
          <div className="tags">
            {p.skills.map((s) => (
              <span className="tag" key={s.name}>
                {s.name} · {s.level}
              </span>
            ))}
          </div>
          <p>擅长工具：{p.tools}</p>
          <h3>参赛经历</h3>
          <p>{p.experience || "未填写"}</p>
          <h3>获奖经历</h3>
          <p>{p.awards || "未填写"}</p>
          <h3>作品集</h3>
          {/^https?:\/\//.test(p.portfolio) ? (
            <a
              className="text-link"
              href={p.portfolio}
              target="_blank"
              rel="noopener noreferrer"
            >
              查看作品集
            </a>
          ) : (
            "未填写"
          )}
        </section>
        {prefs && (
          <section>
            <h3>参赛意向</h3>
            <p>感兴趣的比赛：{prefs.interests}</p>
            <p>比赛类别：{prefs.category}</p>
            <p>意向角色：{prefs.role}</p>
            <p>每周可投入 {prefs.hours} 小时</p>
            <p>参赛目标：{prefs.goal}</p>
            <p>
              跨校组队：{prefs.cross ? "接受" : "不接受"} · 线上协作：
              {prefs.online ? "接受" : "不接受"}
            </p>
            <p>接收邀请：{prefs.invitations ? "愿意" : "暂不接收"}</p>
          </section>
        )}
      </div>
    </>
  );
}
export function PositionEditor({ positions }: { positions: Position[] }) {
  return positions.map((p, i) => (
    <div className="position-edit" key={p.id}>
      <Select label="岗位" name={`role_${i}`} list={roles} value={p.role} />
      <Field
        label="技能要求（用逗号分隔）"
        name={`skills_${i}`}
        value={p.skills.join(",")}
        required
      />
      <Field
        label="招募人数"
        name={`count_${i}`}
        value={p.count}
        type="number"
        min="0"
        max="20"
        required
      />
    </div>
  ));
}
