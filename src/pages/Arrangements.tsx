import React from "react";
import {
  createArrangement,
  persistArrangements,
  suggestArrangementFromRecord,
  type ArrangementDraft,
  type ArrangementItem,
  type ArrangementKind,
  type ArrangementStatus,
} from "@/data/arrangements";
import { formatBubbleTime, formatTimeLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { RecordItem } from "@/types/record";

type ArrangementsProps = {
  arrangements: ArrangementItem[];
  records: RecordItem[];
  onChangeArrangements: (arrangements: ArrangementItem[]) => void;
};

type ArrangementFilter = "active" | "later" | "done";

const filters: ArrangementFilter[] = ["active", "later", "done"];

const kindLabels: Record<ArrangementKind, string> = {
  todo: "待办",
  event: "日程",
  reminder: "提醒",
};

const statusLabels: Record<ArrangementStatus, string> = {
  active: "关注中",
  later: "以后再说",
  done: "已完成",
};

function formatArrangementTime(timestamp: number) {
  const day = formatTimeLabel(timestamp);
  const time = formatBubbleTime(timestamp);
  return day === "今天" ? time : `${day} ${time}`;
}

function getStatusDescription(status: ArrangementStatus) {
  if (status === "active") return "真正值得关注的安排先放在这里，不制造一整片红色逾期压力。";
  if (status === "later") return "暂时没有精力处理的事项，可以先温和地放到以后再说。";
  return "已经结束的安排仍然保留来源上下文，方便回看当时为什么做这件事。";
}

function getPrimaryMeta(item: ArrangementItem) {
  const parts = [item.whenText, item.place, item.people.join("、")].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "还没有补充时间、地点或人物";
}

function sortArrangements(items: ArrangementItem[]) {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) {
      const order: Record<ArrangementStatus, number> = { active: 0, later: 1, done: 2 };
      return order[a.status] - order[b.status];
    }
    return b.updatedAt - a.updatedAt;
  });
}

function suggestionKey(draft: ArrangementDraft) {
  return draft.source?.id ?? `${draft.title}-${draft.whenText ?? ""}`;
}

export default function Arrangements({
  arrangements,
  records,
  onChangeArrangements,
}: ArrangementsProps) {
  const [filter, setFilter] = React.useState<ArrangementFilter>("active");
  const [selectedArrangementId, setSelectedArrangementId] = React.useState<string | null>(null);
  const [showCreateSheet, setShowCreateSheet] = React.useState(false);
  const [draftTitle, setDraftTitle] = React.useState("");
  const [draftWhen, setDraftWhen] = React.useState("");
  const [draftPlace, setDraftPlace] = React.useState("");
  const [draftPeople, setDraftPeople] = React.useState("");
  const [draftNote, setDraftNote] = React.useState("");
  const [draftKind, setDraftKind] = React.useState<ArrangementKind>("todo");

  const existingSourceIds = React.useMemo(() => {
    const ids = new Set<string>();
    arrangements.forEach((item) => {
      item.sources.forEach((source) => ids.add(source.id));
    });
    return ids;
  }, [arrangements]);

  const suggestions = React.useMemo(() => {
    const seen = new Set<string>();
    return records
      .map(suggestArrangementFromRecord)
      .filter((draft): draft is ArrangementDraft => Boolean(draft))
      .filter((draft) => {
        const key = suggestionKey(draft);
        if (existingSourceIds.has(key) || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 3);
  }, [existingSourceIds, records]);

  const visibleArrangements = React.useMemo(
    () => sortArrangements(arrangements).filter((item) => item.status === filter),
    [arrangements, filter]
  );

  const selectedArrangement =
    arrangements.find((item) => item.id === selectedArrangementId) ?? null;
  const activeCount = arrangements.filter((item) => item.status === "active").length;
  const laterCount = arrangements.filter((item) => item.status === "later").length;
  const doneCount = arrangements.filter((item) => item.status === "done").length;

  const persistNextArrangements = (nextArrangements: ArrangementItem[]) => {
    onChangeArrangements(nextArrangements);
    persistArrangements(nextArrangements);
  };

  const updateArrangementStatus = (id: string, status: ArrangementStatus) => {
    const timestamp = Date.now();
    persistNextArrangements(
      arrangements.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              updatedAt: timestamp,
              ...(status === "done" ? { completedAt: timestamp } : {}),
              ...(status === "later" ? { snoozedAt: timestamp } : {}),
            }
          : item
      )
    );
  };

  const addArrangement = (draft: ArrangementDraft) => {
    const arrangement = createArrangement(draft);
    persistNextArrangements([arrangement, ...arrangements]);
    setFilter("active");
    setSelectedArrangementId(arrangement.id);
  };

  const submitManualArrangement = (event: React.FormEvent) => {
    event.preventDefault();
    const title = draftTitle.trim();
    if (!title) return;

    addArrangement({
      title,
      note: draftNote,
      kind: draftKind,
      whenText: draftWhen,
      place: draftPlace,
      people: draftPeople.split(/[、,，\s]+/).filter(Boolean),
    });
    setDraftTitle("");
    setDraftWhen("");
    setDraftPlace("");
    setDraftPeople("");
    setDraftNote("");
    setDraftKind("todo");
    setShowCreateSheet(false);
  };

  return (
    <div className="flex h-full flex-col bg-bg">
      <header className="shrink-0 bg-bg px-4 pb-3 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-semibold leading-7 text-text">安排</h1>
            <p className="mt-1 text-xs leading-5 text-text-tertiary">
              把待办、日程和提醒收束成真正值得关注的少数事项
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateSheet(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-xl leading-none text-on-primary shadow-[0_8px_18px_var(--primary-ring)] transition active:scale-[0.94]"
            aria-label="新建安排"
          >
            +
          </button>
        </div>

        <section className="mt-4 rounded-[16px] border border-[var(--record-card-border)] bg-surface px-3.5 py-3 shadow-[var(--shadow-sm)]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold leading-5 text-text">
                当前关注 {activeCount} 项
              </p>
              <p className="mt-1 text-xs leading-5 text-text-tertiary">
                {laterCount} 项以后再说，{doneCount} 项已完成
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-[12px] bg-fill-4 p-1">
              {filters.map((item) => {
                const active = filter === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setFilter(item)}
                    className={cn(
                      "h-8 rounded-[9px] px-2 text-xs font-medium transition active:scale-[0.97]",
                      active ? "bg-surface text-primary shadow-[var(--shadow-sm)]" : "text-text-tertiary"
                    )}
                  >
                    {statusLabels[item]}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-3 pb-24">
        {suggestions.length > 0 && filter === "active" && (
          <section className="mb-3 rounded-[16px] bg-primary-soft px-3 py-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[15px] font-semibold leading-5 text-primary">
                  可能是安排
                </p>
                <p className="mt-0.5 text-xs leading-5 text-primary">
                  先用本地规则识别，确认后再进入安排列表
                </p>
              </div>
            </div>
            <div className="mt-2 space-y-2">
              {suggestions.map((draft) => (
                <button
                  key={suggestionKey(draft)}
                  type="button"
                  onClick={() => addArrangement(draft)}
                  className="w-full rounded-[12px] bg-surface px-3 py-2.5 text-left transition active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 flex-1 truncate text-[14px] font-medium leading-5 text-text">
                      {draft.title}
                    </p>
                    <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] leading-4 text-on-primary">
                      加入
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs leading-5 text-text-tertiary">
                    {[draft.whenText, draft.place, draft.people?.join("、")]
                      .filter(Boolean)
                      .join(" · ") || draft.source?.label}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="mb-3 px-1">
          <p className="text-xs leading-5 text-text-tertiary">
            {getStatusDescription(filter)}
          </p>
        </section>

        {visibleArrangements.length > 0 ? (
          <div className="space-y-2.5">
            {visibleArrangements.map((item) => (
              <ArrangementCard
                key={item.id}
                item={item}
                onOpen={() => setSelectedArrangementId(item.id)}
                onDone={() => updateArrangementStatus(item.id, "done")}
                onLater={() => updateArrangementStatus(item.id, "later")}
                onReactivate={() => updateArrangementStatus(item.id, "active")}
              />
            ))}
          </div>
        ) : (
          <div className="flex min-h-[260px] items-center justify-center px-8 text-center">
            <div>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-fill-4 text-xl text-text-tertiary">
                安
              </div>
              <p className="mt-3 text-[15px] font-medium leading-6 text-text">
                暂无{statusLabels[filter]}安排
              </p>
              <p className="mt-1 text-xs leading-5 text-text-tertiary">
                可以先手动创建一条，也可以从快记和对话里确认识别建议。
              </p>
            </div>
          </div>
        )}
      </main>

      {showCreateSheet && (
        <ArrangementCreateSheet
          title={draftTitle}
          whenText={draftWhen}
          place={draftPlace}
          people={draftPeople}
          note={draftNote}
          kind={draftKind}
          onTitleChange={setDraftTitle}
          onWhenChange={setDraftWhen}
          onPlaceChange={setDraftPlace}
          onPeopleChange={setDraftPeople}
          onNoteChange={setDraftNote}
          onKindChange={setDraftKind}
          onSubmit={submitManualArrangement}
          onClose={() => setShowCreateSheet(false)}
        />
      )}

      {selectedArrangement && (
        <ArrangementDetailSheet
          item={selectedArrangement}
          onClose={() => setSelectedArrangementId(null)}
          onDone={() => updateArrangementStatus(selectedArrangement.id, "done")}
          onLater={() => updateArrangementStatus(selectedArrangement.id, "later")}
          onReactivate={() => updateArrangementStatus(selectedArrangement.id, "active")}
        />
      )}
    </div>
  );
}

function ArrangementCard({
  item,
  onOpen,
  onDone,
  onLater,
  onReactivate,
}: {
  item: ArrangementItem;
  onOpen: () => void;
  onDone: () => void;
  onLater: () => void;
  onReactivate: () => void;
}) {
  return (
    <article className="rounded-[16px] border border-[var(--record-card-border)] bg-surface px-3.5 py-3 shadow-[var(--shadow-sm)]">
      <button type="button" onClick={onOpen} className="w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-fill-4 px-2 py-0.5 text-[11px] leading-4 text-text-tertiary">
                {kindLabels[item.kind]}
              </span>
              {item.sources.length > 1 && (
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] leading-4 text-primary">
                  {item.sources.length} 条上下文
                </span>
              )}
            </div>
            <h2 className="mt-2 text-[16px] font-semibold leading-6 text-text">
              {item.title}
            </h2>
            <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-text-tertiary">
              {getPrimaryMeta(item)}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-1 text-[11px] leading-4",
              item.status === "active" && "bg-primary-soft text-primary",
              item.status === "later" && "bg-fill-4 text-text-tertiary",
              item.status === "done" && "bg-fill-4 text-text-disabled"
            )}
          >
            {statusLabels[item.status]}
          </span>
        </div>
      </button>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border-light pt-2.5">
        <p className="min-w-0 flex-1 truncate text-xs leading-5 text-text-tertiary">
          {item.sources[0]?.label ?? "手动创建"} · {formatArrangementTime(item.updatedAt)}
        </p>
        {item.status === "active" ? (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onLater}
              className="h-8 rounded-full bg-fill-4 px-3 text-xs text-text-muted transition active:scale-[0.96]"
            >
              以后再说
            </button>
            <button
              type="button"
              onClick={onDone}
              className="h-8 rounded-full bg-primary px-3 text-xs font-medium text-on-primary transition active:scale-[0.96]"
            >
              完成
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onReactivate}
            className="h-8 rounded-full bg-primary-soft px-3 text-xs font-medium text-primary transition active:scale-[0.96]"
          >
            重新关注
          </button>
        )}
      </div>
    </article>
  );
}

function ArrangementCreateSheet({
  title,
  whenText,
  place,
  people,
  note,
  kind,
  onTitleChange,
  onWhenChange,
  onPlaceChange,
  onPeopleChange,
  onNoteChange,
  onKindChange,
  onSubmit,
  onClose,
}: {
  title: string;
  whenText: string;
  place: string;
  people: string;
  note: string;
  kind: ArrangementKind;
  onTitleChange: (value: string) => void;
  onWhenChange: (value: string) => void;
  onPlaceChange: (value: string) => void;
  onPeopleChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onKindChange: (value: ArrangementKind) => void;
  onSubmit: (event: React.FormEvent) => void;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-overlay-light"
        onClick={onClose}
        aria-label="关闭新建安排"
      />
      <form
        onSubmit={onSubmit}
        className="relative max-h-[86%] overflow-y-auto rounded-t-[22px] bg-surface px-4 pb-5 pt-4 shadow-[0_-10px_30px_rgba(0,0,0,0.12)]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold leading-6 text-text">新建安排</h2>
          <button
            type="button"
            className="h-9 rounded-full px-3 text-sm font-medium text-primary transition active:scale-[0.96]"
            onClick={onClose}
          >
            取消
          </button>
        </div>

        <label className="mt-4 block text-xs font-medium leading-5 text-text-tertiary">
          要安排什么
          <input
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            autoFocus
            placeholder="例如：后天去医院复查"
            className="mt-1 h-11 w-full rounded-[12px] border border-border bg-bg px-3 text-[15px] text-text outline-none transition placeholder:text-input-placeholder focus:border-primary focus:shadow-[var(--shadow-focus)]"
          />
        </label>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {(["todo", "event", "reminder"] as ArrangementKind[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onKindChange(item)}
              className={cn(
                "h-10 rounded-[12px] border text-sm transition active:scale-[0.97]",
                kind === item
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border bg-bg text-text-muted"
              )}
            >
              {kindLabels[item]}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <ArrangementField label="时间" value={whenText} onChange={onWhenChange} placeholder="明天上午" />
          <ArrangementField label="地点" value={place} onChange={onPlaceChange} placeholder="公司 / 医院" />
        </div>
        <ArrangementField
          label="相关人"
          value={people}
          onChange={onPeopleChange}
          placeholder="同事、家人、面试官"
        />
        <label className="mt-3 block text-xs font-medium leading-5 text-text-tertiary">
          补充说明
          <textarea
            value={note}
            onChange={(event) => onNoteChange(event.target.value)}
            placeholder="可以补充背景、来源或提醒方式"
            className="mt-1 min-h-[88px] w-full resize-none rounded-[12px] border border-border bg-bg px-3 py-2.5 text-[15px] leading-6 text-text outline-none transition placeholder:text-input-placeholder focus:border-primary focus:shadow-[var(--shadow-focus)]"
          />
        </label>

        <button
          type="submit"
          disabled={!title.trim()}
          className="mt-4 h-11 w-full rounded-[12px] bg-primary text-[15px] font-semibold text-on-primary transition active:scale-[0.98] disabled:opacity-40"
        >
          保存安排
        </button>
      </form>
    </div>
  );
}

function ArrangementField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="mt-3 block text-xs font-medium leading-5 text-text-tertiary">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1 h-11 w-full rounded-[12px] border border-border bg-bg px-3 text-[15px] text-text outline-none transition placeholder:text-input-placeholder focus:border-primary focus:shadow-[var(--shadow-focus)]"
      />
    </label>
  );
}

function ArrangementDetailSheet({
  item,
  onClose,
  onDone,
  onLater,
  onReactivate,
}: {
  item: ArrangementItem;
  onClose: () => void;
  onDone: () => void;
  onLater: () => void;
  onReactivate: () => void;
}) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-overlay-light"
        onClick={onClose}
        aria-label="关闭安排详情"
      />
      <section className="relative max-h-[88%] overflow-y-auto rounded-t-[22px] bg-surface px-4 pb-5 pt-4 shadow-[0_-10px_30px_rgba(0,0,0,0.12)]">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
            {statusLabels[item.status]}
          </span>
          <button
            type="button"
            className="h-9 rounded-full px-3 text-sm font-medium text-primary transition active:scale-[0.96]"
            onClick={onClose}
          >
            完成
          </button>
        </div>

        <h2 className="mt-4 text-[20px] font-semibold leading-7 text-text">{item.title}</h2>
        {item.note && (
          <p className="mt-2 whitespace-pre-wrap text-[14px] leading-6 text-text-muted">
            {item.note}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <DetailMeta label="类型" value={kindLabels[item.kind]} />
          <DetailMeta label="时间" value={item.whenText || "未设置"} />
          <DetailMeta label="地点" value={item.place || "未设置"} />
          <DetailMeta label="相关人" value={item.people.join("、") || "未设置"} />
        </div>

        <section className="mt-5">
          <h3 className="text-[15px] font-semibold leading-5 text-text">
            相关上下文
          </h3>
          <div className="mt-2 space-y-2">
            {item.sources.map((source) => (
              <div key={source.id} className="rounded-[12px] bg-bg px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate text-xs font-medium leading-5 text-primary">
                    {source.label}
                  </p>
                  <p className="shrink-0 text-[11px] leading-4 text-text-tertiary">
                    {formatArrangementTime(source.createdAt)}
                  </p>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[13px] leading-5 text-text-muted">
                  {source.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-5 flex gap-2">
          {item.status === "active" ? (
            <>
              <button
                type="button"
                onClick={onLater}
                className="h-11 flex-1 rounded-[12px] bg-fill-4 text-sm font-medium text-text-muted transition active:scale-[0.98]"
              >
                以后再说
              </button>
              <button
                type="button"
                onClick={onDone}
                className="h-11 flex-1 rounded-[12px] bg-primary text-sm font-semibold text-on-primary transition active:scale-[0.98]"
              >
                标记完成
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onReactivate}
              className="h-11 flex-1 rounded-[12px] bg-primary text-sm font-semibold text-on-primary transition active:scale-[0.98]"
            >
              重新关注
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function DetailMeta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[12px] bg-bg px-3 py-2.5">
      <p className="text-[11px] leading-4 text-text-tertiary">{label}</p>
      <p className="mt-1 truncate text-[14px] font-medium leading-5 text-text">{value}</p>
    </div>
  );
}
