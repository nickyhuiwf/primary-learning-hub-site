// No React dependency or private worksheet content: the existing app supplies React.
export const LESSON_ID = "custom-ra-ws4-20261126";
export const EXPECTED_IDS = ["A", "B", "C", "D"].flatMap((g, i) =>
  Array.from({ length: [10, 8, 5, 10][i] }, (_, n) => g + (n + 1)),
);
export function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + stable(value[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) throw new Error("secure");
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export function matchesOwner(profile, owner) {
  const norm = (s) => (typeof s === "string" ? s.trim().toUpperCase() : "");
  const target = norm(owner);
  return (
    !!target &&
    [profile?.name, profile?.nameEn].some((name) => {
      const text = norm(name);
      return text === target || text.split(/[^\p{L}\p{N}_]+/u).includes(target);
    })
  );
}
export function authorizedProfile(saved, id, owner) {
  const matches = saved.profiles.filter((p) => matchesOwner(p, owner));
  if (matches.length !== 1 || matches[0].id !== id || matches[0].deleted)
    throw new Error("owner");
  return matches[0];
}
export function normalizeLesson(raw) {
  if (
    !raw ||
    raw.id !== LESSON_ID ||
    raw.subject !== "en" ||
    raw.kind !== "dictation" ||
    raw.date !== "2026-11-26" ||
    raw.title !== "Reading Aloud W.S. (4)" ||
    !/^https:\/\/youtu\.be\/[\w-]{11}$/.test(raw.url) ||
    typeof raw.notes !== "string" ||
    raw.notes.length > 3000 ||
    !Array.isArray(raw.items) ||
    raw.items.length !== 33
  )
    throw new Error("format");
  try {
    JSON.parse(raw.notes);
  } catch {
    throw new Error("format");
  }
  const ids = new Set(raw.items.map((item) => item?.id));
  if (ids.size !== 33 || EXPECTED_IDS.some((id) => !ids.has(id)))
    throw new Error("format");
  const items = raw.items.map((item) => {
    const result = { id: item.id };
    for (const key of ["answer", "prompt", "group", "detail", "meaning"]) {
      if (
        typeof item[key] !== "string" ||
        !item[key].trim() ||
        item[key].trim().length > 300
      )
        throw new Error("format");
      result[key] = item[key].trim();
    }
    return result;
  });
  return {
    id: raw.id,
    subject: raw.subject,
    kind: raw.kind,
    date: raw.date,
    title: raw.title,
    items,
    url: raw.url,
    notes: raw.notes,
  };
}
export async function verifyFile(bytes, config) {
  // Hash the untouched bytes BEFORE decoding JSON, including whitespace/BOM/newlines.
  if ((await sha256(bytes)) !== config.fileHash) throw new Error("hash");
  let data;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("format");
  }
  if (typeof data.owner !== "string" || !data.owner.trim())
    throw new Error("owner");
  const lesson = normalizeLesson(data.lesson);
  if (
    (await sha256(new TextEncoder().encode(stable(lesson)))) !==
    config.lessonHash
  )
    throw new Error("hash");
  return { lesson, owner: data.owner };
}
export function prepareImport(saved, profileId, lesson, parse, owner) {
  const profile = authorizedProfile(saved, profileId, owner);
  const next = { ...lesson, student: profile.id };
  const conflicts = [...saved.custom, ...saved.familyLessons].filter(
    (l) => l.id === next.id,
  );
  if (conflicts.length) {
    if (
      conflicts.length !== 1 ||
      !saved.familyLessons.includes(conflicts[0]) ||
      stable(conflicts[0]) !== stable(next)
    )
      throw new Error("conflict");
    return { record: saved, lesson: conflicts[0], added: false };
  }
  return {
    record: parse({ ...saved, familyLessons: [...saved.familyLessons, next] }),
    lesson: next,
    added: true,
  };
}
export function createWS4Host(React, config) {
  const h = React.createElement;
  const labels = {
    owner: [
      "學生身份不符或存在同名衝突；請先在家長帳戶選中正確學生。",
      "Student identity does not match, or multiple matching profiles exist. Select the correct student as a parent.",
    ],
    hash: [
      "檔案與核准版本不符；未加入任何教材。",
      "File does not match the approved version. Nothing was imported.",
    ],
    format: [
      "教材格式不符；原有資料未改動。",
      "Invalid lesson format. Existing data is unchanged.",
    ],
    conflict: [
      "此教材 ID 已存在不同內容或學生；不能覆蓋。",
      "This lesson ID already belongs to different content or a student. It cannot be overwritten.",
    ],
    storage: [
      "無法儲存，請檢查本機儲存或重新載入。",
      "Cannot save. Check local storage or reload.",
    ],
    secure: [
      "需要 HTTPS 或 localhost 才可安全核對檔案。",
      "HTTPS or localhost is required to verify this file.",
    ],
    frame: [
      "未能開啟本站練習，請關閉後重試。",
      "The local exercise could not start. Close and retry.",
    ],
  };
  return function WS4Host(props) {
    const {
      saved,
      profile,
      parent,
      readOnly,
      english,
      lesson: detailLesson,
      allowImport,
      parse,
      persist,
      complete,
      current,
    } = props;
    const [error, setError] = React.useState("");
    const [status, setStatus] = React.useState("");
    const [busy, setBusy] = React.useState(false);
    const [installed, setInstalled] = React.useState(null);
    const [open, setOpen] = React.useState(false);
    const dialog = React.useRef(null),
      opener = React.useRef(null),
      mounted = React.useRef(true),
      generation = React.useRef(0),
      latest = React.useRef(props);
    latest.current = props;
    const pick = React.useRef(null);
    const t = (zh, en) => (english ? en : zh);
    React.useEffect(() => {
      if (readOnly) setOpen(false);
    }, [readOnly]);
    React.useEffect(() => {
      mounted.current = true;
      return () => {
        mounted.current = false;
        generation.current++;
      };
    }, []);
    React.useEffect(() => {
      let active = true;
      generation.current++;
      setError("");
      setInstalled(null);
      (async () => {
        if (!profile || (detailLesson && detailLesson.id !== LESSON_ID)) return;
        const all = [...saved.custom, ...saved.familyLessons].filter(
          (l) => l.id === LESSON_ID,
        );
        if (!all.length) return;
        try {
          if (all[0].student !== profile.id) return;
          if (
            all.length !== 1 ||
            !saved.familyLessons.includes(all[0]) ||
            all[0].student !== profile.id
          )
            throw new Error("conflict");
          const normalized = normalizeLesson(all[0]);
          if (
            (await sha256(new TextEncoder().encode(stable(normalized)))) !==
            config.lessonHash
          )
            throw new Error("conflict");
          if (active) setInstalled(all[0]);
        } catch (e) {
          if (active) setError(labels[e.message] ? e.message : "format");
        }
      })();
      return () => {
        active = false;
      };
    }, [
      profile?.id,
      saved.profiles,
      saved.familyLessons,
      saved.custom,
      detailLesson?.id,
    ]);
    const close = () => {
      setOpen(false);
      queueMicrotask(() => opener.current?.focus());
    };
    React.useEffect(() => {
      if (!open || !dialog.current) return;
      const node = dialog.current;
      const previous = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      node.showModal();
      return () => {
        if (node.open) node.close();
        document.body.style.overflow = previous;
      };
    }, [open]);
    async function importFile(event) {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file || busy) return;
      const token = generation.current;
      setBusy(true);
      setError("");
      setStatus("");
      try {
        if (!parent || !allowImport || readOnly || !profile || !current())
          throw new Error("storage");
        if (!file.size || file.size > 262144) throw new Error("format");
        const { lesson, owner } = await verifyFile(
          await file.arrayBuffer(),
          config,
        );
        if (!mounted.current || token !== generation.current) return;
        const now = latest.current;
        if (
          !now.parent ||
          !now.allowImport ||
          now.readOnly ||
          now.profile?.id !== profile.id ||
          !now.current()
        )
          throw new Error("storage");
        const prepared = prepareImport(
          now.saved,
          profile.id,
          lesson,
          now.parse,
          owner,
        );
        if (prepared.added && !now.persist(prepared.record))
          throw new Error("storage");
        setInstalled(prepared.lesson);
        setStatus(prepared.added ? "added" : "existing");
      } catch (e) {
        if (mounted.current && token === generation.current)
          setError(labels[e.message] ? e.message : "format");
      } finally {
        if (mounted.current) setBusy(false);
      }
    }
    if (!profile || (detailLesson && detailLesson.id !== LESSON_ID))
      return null;
    const canImport = parent && allowImport && !detailLesson;
    if (
      !installed &&
      !error &&
      (!canImport ||
        saved.familyLessons.some(
          (l) => l.id === LESSON_ID && l.student !== profile.id,
        ))
    )
      return null;
    return h(
      "section",
      {
        className: "ws4-host",
        "aria-label": t("英文默書擴充", "English dictation extension"),
      },
      h(
        "div",
        { className: "ws4-host-heading" },
        h("span", { "aria-hidden": true, className: "ws4-host-badge" }, "Aa"),
        h(
          "div",
          null,
          h(
            "h2",
            null,
            t("英文朗讀・互動默書", "Reading aloud · Interactive dictation"),
          ),
          h("p", null, "Reading Aloud W.S. (4)", h("br"), "2026-11-26"),
        ),
      ),
      h(
        "p",
        null,
        installed
          ? t(
              "翻卡、聽音、拼句，準備好就試做模擬默書。",
              "Flip, listen and build sentences before your mock test.",
            )
          : t(
              "請選擇這位學生的私人教材檔案。",
              "Choose the private lesson file for this student.",
            ),
      ),
      h(
        "div",
        { className: "ws4-host-actions" },
        installed &&
          h(
            "button",
            {
              type: "button",
              className: "primary",
              ref: opener,
              disabled: readOnly,
              onClick: () => {
                setError("");
                setOpen(true);
              },
            },
            t("開始互動練習", "Start interactive practice"),
          ),
        installed &&
          !detailLesson &&
          h(
            "a",
            {
              className: "soft ws4-host-native",
              href: "#/lesson/" + installed.id,
            },
            t("一般默書", "Standard dictation"),
          ),
        installed &&
          h(
            "a",
            {
              className: "soft ws4-host-native",
              href: "#/lesson/" + installed.id + "/bank",
            },
            t("查看題庫", "Word bank"),
          ),
        canImport &&
          h(
            "button",
            {
              type: "button",
              className: "soft",
              disabled: readOnly || busy,
              onClick: () => pick.current?.click(),
            },
            busy
              ? t("正在核對…", "Verifying…")
              : t("匯入英文默書", "Import English dictation"),
          ),
        canImport &&
          h("input", {
            ref: pick,
            type: "file",
            accept: ".json,application/json",
            hidden: true,
            onChange: importFile,
            "aria-label": t(
              "選擇私人英文默書檔",
              "Choose private dictation file",
            ),
          }),
      ),
      readOnly &&
        h(
          "p",
          { role: "status" },
          t(
            "目前唯讀；匯入與互動練習暫停，不會寫入進度。",
            "Read-only mode: importing and interactive practice are paused; progress will not be written.",
          ),
        ),
      error &&
        h(
          "p",
          { role: "alert", className: "ws4-host-error" },
          t(...labels[error]),
        ),
      status &&
        h(
          "p",
          { role: "status" },
          status === "added"
            ? t("已加入英文默書及練習。", "Added to dictation and practice.")
            : status === "complete"
              ? t("已記錄今日溫習完成。", "Today’s revision is recorded.")
              : t(
                  "已安裝此教材，沒有重複加入。",
                  "Already installed. No duplicate was added.",
                ),
        ),
      open &&
        installed &&
        h(
          "dialog",
          {
            ref: dialog,
            className: "ws4-host-dialog",
            "aria-label": t("互動英文默書", "Interactive English dictation"),
            onCancel: (e) => {
              e.preventDefault();
              close();
            },
          },
          h(
            "div",
            { className: "ws4-host-toolbar" },
            h("strong", null, "Reading Aloud W.S. (4)"),
            h(
              "button",
              { type: "button", onClick: close },
              t("關閉・返回", "Close · Return"),
            ),
          ),
          error &&
            h(
              "p",
              { role: "alert", className: "ws4-host-error" },
              t(...labels[error]),
            ),
          status === "complete" &&
            h(
              "p",
              { role: "status" },
              t("已記錄今日溫習完成。", "Today’s revision is recorded."),
            ),
          h("iframe", {
            src: "./ws4/",
            title: t("英文朗讀互動練習", "Reading aloud interactive practice"),
            onLoad: (event) => {
              const frame = event.currentTarget;
              const session = installed;
              let active = true;
              const sessionClose = () => {
                active = false;
                close();
              };
              try {
                const start = frame.contentWindow.startLesson;
                if (typeof start !== "function") throw new Error("frame");
                start({
                  lesson: session,
                  english,
                  student: profile.id,
                  name: profile.nameEn || profile.name,
                  close: sessionClose,
                  complete: () => {
                    const now = latest.current;
                    if (
                      !active ||
                      !mounted.current ||
                      !frame.isConnected ||
                      now.readOnly ||
                      now.profile?.id !== session.student
                    )
                      return false;
                    if (
                      !now.saved.familyLessons.some(
                        (l) =>
                          l.id === session.id && l.student === session.student,
                      )
                    )
                      return false;
                    if (!now.current()) {
                      setError("storage");
                      return false;
                    }
                    if (!now.complete(session) || !now.current()) {
                      setError("storage");
                      return false;
                    }
                    setStatus("complete");
                    return true;
                  },
                });
              } catch {
                setError("frame");
              }
            },
          }),
        ),
    );
  };
}
