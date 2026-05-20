import type { RecordItem, RecordReference } from "@/types/record";

export type ArrangementStatus = "active" | "done" | "later";
export type ArrangementKind = "todo" | "event" | "reminder";
export type ArrangementSourceType = "manual" | "self" | "test" | "ai" | "quick";

export type ArrangementSource = {
  id: string;
  type: ArrangementSourceType;
  label: string;
  text: string;
  createdAt: number;
  record?: RecordReference;
};

export type ArrangementItem = {
  id: string;
  title: string;
  note: string;
  status: ArrangementStatus;
  kind: ArrangementKind;
  whenText: string;
  place: string;
  people: string[];
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  snoozedAt?: number;
  sources: ArrangementSource[];
};

export type ArrangementDraft = {
  title: string;
  note?: string;
  kind?: ArrangementKind;
  whenText?: string;
  place?: string;
  people?: string[];
  source?: ArrangementSource;
};

export const arrangementsStorageKey = "arkme-demo.arrangements";

const seedBaseTime = 1760000003000;

function makeRecordReference(record: RecordItem): RecordReference {
  return {
    uid: record.uid,
    text_content: record.text_content,
    send_at: record.send_at,
    create_at: record.create_at,
    update_at: record.update_at,
    ...(record.sourceConversation ? { sourceConversation: record.sourceConversation } : {}),
    ...(record.referencedRecord ? { referencedRecord: record.referencedRecord } : {}),
  };
}

export function buildArrangementSource(record: RecordItem): ArrangementSource {
  const sourceType = record.sourceConversation?.type ?? "quick";
  const sourceLabel =
    record.sourceConversation?.label ??
    record.referencedRecord?.sourceConversation?.label ??
    "我的快记";

  return {
    id: `source-${record.uid}`,
    type: sourceType,
    label: sourceLabel,
    text: record.text_content,
    createdAt: record.send_at,
    record: makeRecordReference(record),
  };
}

export function getDefaultArrangements(): ArrangementItem[] {
  return [
    {
      id: "arrangement-demo-hospital",
      title: "后天去医院复查鼻子恢复情况",
      note: "先把候选题面中提到的“去医院”场景落成一条可查看、可完成、可延期的安排。",
      status: "active",
      kind: "event",
      whenText: "后天上午",
      place: "医院",
      people: ["我"],
      createdAt: seedBaseTime,
      updatedAt: seedBaseTime,
      sources: [
        {
          id: "source-demo-hospital",
          type: "manual",
          label: "手动创建",
          text: "后天去一趟医院，复查鼻子恢复情况。",
          createdAt: seedBaseTime,
        },
      ],
    },
    {
      id: "arrangement-demo-breakfast",
      title: "明天到公司帮同事带早餐",
      note: "模拟从私聊消息中识别出的承诺类安排，后续可以继续接入真实 AI 判断。",
      status: "active",
      kind: "todo",
      whenText: "明天到公司前",
      place: "公司",
      people: ["同事"],
      createdAt: seedBaseTime + 1000,
      updatedAt: seedBaseTime + 1000,
      sources: [
        {
          id: "source-demo-breakfast",
          type: "test",
          label: "私聊消息",
          text: "明天来公司帮我带个早餐。我回复：好的。",
          createdAt: seedBaseTime + 1000,
        },
      ],
    },
  ];
}

function readJsonValue(key: string): unknown {
  if (typeof window === "undefined") return null;

  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function writeJsonValue(key: string, value: unknown) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep the demo usable if localStorage is blocked.
  }
}

function normalizeString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeTimestamp(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeKind(value: unknown): ArrangementKind {
  if (value === "event" || value === "reminder" || value === "todo") return value;
  return "todo";
}

function normalizeStatus(value: unknown): ArrangementStatus {
  if (value === "done" || value === "later" || value === "active") return value;
  return "active";
}

function normalizeSourceType(value: unknown): ArrangementSourceType {
  if (value === "manual" || value === "self" || value === "test" || value === "ai" || value === "quick") {
    return value;
  }
  return "manual";
}

function normalizeSource(value: unknown, index: number): ArrangementSource | null {
  if (!value || typeof value !== "object") return null;

  const source = value as Partial<ArrangementSource>;
  const text = normalizeString(source.text);
  if (!text) return null;

  return {
    id: normalizeString(source.id) || `source-${index}`,
    type: normalizeSourceType(source.type),
    label: normalizeString(source.label) || "来源",
    text,
    createdAt: normalizeTimestamp(source.createdAt, Date.now() + index),
    ...(source.record ? { record: source.record } : {}),
  };
}

function normalizeArrangement(value: unknown, index: number): ArrangementItem | null {
  if (!value || typeof value !== "object") return null;

  const item = value as Partial<ArrangementItem>;
  const title = normalizeString(item.title);
  if (!title) return null;

  const createdAt = normalizeTimestamp(item.createdAt, Date.now() + index);
  const sources = Array.isArray(item.sources)
    ? item.sources
        .map(normalizeSource)
        .filter((source): source is ArrangementSource => Boolean(source))
    : [];

  return {
    id: normalizeString(item.id) || `arrangement-${index}`,
    title,
    note: normalizeString(item.note),
    status: normalizeStatus(item.status),
    kind: normalizeKind(item.kind),
    whenText: normalizeString(item.whenText),
    place: normalizeString(item.place),
    people: Array.isArray(item.people)
      ? item.people.map(normalizeString).filter(Boolean)
      : [],
    createdAt,
    updatedAt: normalizeTimestamp(item.updatedAt, createdAt),
    ...(item.completedAt ? { completedAt: normalizeTimestamp(item.completedAt, createdAt) } : {}),
    ...(item.snoozedAt ? { snoozedAt: normalizeTimestamp(item.snoozedAt, createdAt) } : {}),
    sources,
  };
}

export function getInitialArrangements() {
  const parsedValue = readJsonValue(arrangementsStorageKey);
  if (!Array.isArray(parsedValue)) return getDefaultArrangements();

  const arrangements = parsedValue
    .map(normalizeArrangement)
    .filter((item): item is ArrangementItem => Boolean(item));

  return arrangements.length > 0 ? arrangements : getDefaultArrangements();
}

export function persistArrangements(arrangements: ArrangementItem[]) {
  writeJsonValue(arrangementsStorageKey, arrangements);
}

export function createArrangement(draft: ArrangementDraft): ArrangementItem {
  const timestamp = Date.now();
  const title = draft.title.trim();

  return {
    id: `arrangement-${timestamp}`,
    title,
    note: draft.note?.trim() ?? "",
    status: "active",
    kind: draft.kind ?? "todo",
    whenText: draft.whenText?.trim() ?? "",
    place: draft.place?.trim() ?? "",
    people: draft.people?.map((person) => person.trim()).filter(Boolean) ?? [],
    createdAt: timestamp,
    updatedAt: timestamp,
    sources: draft.source
      ? [draft.source]
      : [
          {
            id: `source-manual-${timestamp}`,
            type: "manual",
            label: "手动创建",
            text: title,
            createdAt: timestamp,
          },
        ],
  };
}

const timePattern =
  /(今天|明天|后天|周[一二三四五六日天]|星期[一二三四五六日天]|上午|下午|晚上|今晚|月底|下周|本周|\d{1,2}[点:：]\d{0,2}|\d{1,2}月\d{1,2}[日号]?)/;

const intentPattern =
  /(记得|提醒|安排|要去|需要|得去|帮.*带|带个|开会|复查|体检|医院|提交|处理|跟进|确认|预约|报名|买|取|还|发给|回复|准备)/;

function inferKind(text: string): ArrangementKind {
  if (/提醒|记得/.test(text)) return "reminder";
  if (/开会|预约|体检|复查|医院|到公司|见面/.test(text)) return "event";
  return "todo";
}

function inferWhenText(text: string) {
  return text.match(timePattern)?.[0] ?? "";
}

function inferPlace(text: string) {
  if (/医院/.test(text)) return "医院";
  if (/公司/.test(text)) return "公司";
  if (/家里|回家|家/.test(text)) return "家";
  return "";
}

function inferPeople(text: string, sourceLabel: string) {
  const people = new Set<string>();
  if (/同事|公司/.test(text)) people.add("同事");
  if (/爸爸|爸/.test(text)) people.add("爸爸");
  if (/姐姐|姐/.test(text)) people.add("姐姐");
  if (/面试官/.test(sourceLabel)) people.add("面试官");
  return Array.from(people);
}

function buildSuggestionTitle(text: string) {
  const normalizedText = text.replace(/\s+/g, " ").trim();
  if (normalizedText.length <= 24) return normalizedText;
  return `${normalizedText.slice(0, 24)}...`;
}

export function suggestArrangementFromRecord(record: RecordItem): ArrangementDraft | null {
  const text = record.text_content.trim();
  if (!text || (!timePattern.test(text) && !intentPattern.test(text))) {
    return null;
  }

  const source = buildArrangementSource(record);
  return {
    title: buildSuggestionTitle(text),
    note: "由 Demo 本地规则从快记或对话中识别，后续可接入模型进行确认和合并。",
    kind: inferKind(text),
    whenText: inferWhenText(text),
    place: inferPlace(text),
    people: inferPeople(text, source.label),
    source,
  };
}
