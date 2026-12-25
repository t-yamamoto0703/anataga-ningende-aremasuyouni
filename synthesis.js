"use strict";

// 定型文登録→63件で上限メッセージを出す
// 外部作成JSONの63件上の定型文読み込み→メッセージ表示→切り捨て（現状はサイレント）
// 違反ノードについて
// cssホバー系統一
// css テキストエリアと.toggleFreeTextModeBtn(absolute) box-sizing: border-box;解除中（様子見）
// calc,var,使っていない要素等整理
// 余裕があればBEM化
// quickWords アルゴリズム統一（helperSpeakMap）
// スクリーンキーボードからの予測・候補挿入時の発音スキップ（状況次第でlength管理脱却）
// 初期化・イベント登録関係整理

(() => {
  // ==================================================
  // DOM要素
  // ==================================================
  const clearBtn = document.querySelector(".clearBtn");
  const stopBtn = document.querySelector(".stopBtn");
  const lockBtn = document.querySelector(".lockBtn");
  const pageBtnList = document.querySelector(".pageBtnList");
  const phraseSection = document.querySelector(".phraseSection");
  const phraseList = document.querySelector(".phraseList");
  const quickList = document.querySelector(".quickList");
  const freeTextHelperBtn = document.querySelector(".toggleFreeTextModeBtn");
  const typingArea = document.querySelector(".typingArea");
  const statusDiv = document.querySelector(".statusDiv");
  const statusText = document.querySelector(".statusText");
  const speakerSelect = document.querySelector(".speakerSelect");
  const speedRange = document.querySelector(".speedRange");
  const speedValue = document.querySelector(".speedValue");
  const toggleLangBtn = document.querySelector(".toggleLangBtn");
  const importJsonInput = document.querySelector(".importJsonInput");
  const importJsonBtn = document.querySelector(".importJsonBtn");
  const exportJsonBtn = document.querySelector(".exportJsonBtn");
  const clearCustomPhrasesBtn = document.querySelector(
    ".clearCustomPhrasesBtn",
  );
  const openAddPhraseModalBtn = document.querySelector(
    ".openAddPhraseModalBtn",
  );
  const phraseModalBackdrop = document.querySelector(".phraseModalBackdrop");
  const newPhraseInput = document.querySelector(".newPhraseInput");
  const phraseModalMsg = document.querySelector(".phraseModalMsg");
  const cancelPhraseModalBtn = document.querySelector(".cancelPhraseModalBtn");
  const confirmAddPhraseBtn = document.querySelector(".confirmAddPhraseBtn");
  const customPhraseCount = document.querySelector(".customPhraseCount");
  const customPhraseList = document.querySelector(".customPhraseList");

  // ==================================================
  // 定数・データ・ストレージキー
  // ==================================================
  const ITEMS_PER_PAGE = 9;
  const MAX_PAGES = 10;
  const MAX_IMPORT_FILE_SIZE = 1024 * 1024;
  const STORAGE_KEY_CUSTOM_PHRASES = "customPhrases_v1";

  const texts = [
    // 1ページ目：挨拶文
    "おはようございます",
    "よろしくお願いします",
    "お疲れさまです",
    "ありがとうございます",
    "ありがとうございました",
    "失礼します",
    "失礼しました",
    "お先に失礼します",
    "お疲れさまでした",
    // 2ページ目
    "はい",
    "いいえ",
    "よく聞き取れませんでした",
    "承知いたしました",
    "少々お待ち下さい",
    "もう一度お願いします",
    "大丈夫です",
    "確認します",
    "難しいです",
    // 3ページ目
    "申し訳ありません",
    "無理です",
    "保留させてください",
    "その解釈で問題ありません",
    "少し違います",
    "そのような意図ではありません",
    "",
    "",
    "",
  ];

  // 右側に常備する固定ボタン（3行 × 4列 = 12語）
  const quickWords = [
    { label: "に", insert: "に", speak: "に" },
    { label: "を", insert: "を", speak: "お" },
    { label: "です", insert: "です", speak: "です" },
    { label: "ます", insert: "ます", speak: "ます" },
    { label: "は", insert: "は", speak: "わ" },
    { label: "が", insert: "が", speak: "が" },
    { label: "でした", insert: "でした", speak: "でした" },
    { label: "ました", insert: "ました", speak: "ました" },
    { label: "の", insert: "の", speak: "の" },
    { label: "と", insert: "と", speak: "と" },
    { label: "か", insert: "か", speak: "か" },
    { label: "ません", insert: "ません", speak: "ません" },
  ];

  // 日本語自由文モード（3行 × 10列 = 30語）
  const freeTextHelperWords = [
    "はい",
    "に",
    "を",
    "は",
    "と",
    "の",
    "で",
    "です",
    "でした",
    "か",
    "いいえ",
    "から",
    "まで",
    "も",
    "かも",
    "しれません",
    "が",
    "ます",
    "ました",
    "ません",
    "ありがとうございます",
    "けれど",
    "失礼いたしました",
    "それと",
    "申し訳ありません",
    "だけ",
    "しか",
    "より",
    "以上です",
    "おわり",
  ];

  const helperSpeakMap = {
    は: "わ",
    を: "お",
  };

  // ==================================================
  // 状態変数
  // ==================================================
  let speechQueue = [];
  let isSpeaking = false;
  let currentSpeakingText = "";
  let pendingSuffix = "";
  let lastLength = 0;
  let currentPage = 0;
  let isSpeechLocked = false;
  let isFreeTextHelperMode = false;

  // ==================================================
  // テキストエリア
  // ==================================================
  const insertTextAtCursor = (
    textToInsert,
    { addSpaceBefore = false } = {},
  ) => {
    const start = typingArea.selectionStart ?? typingArea.value.length;
    const end = typingArea.selectionEnd ?? typingArea.value.length;
    const before = typingArea.value.slice(0, start);
    const after = typingArea.value.slice(end);

    const needsSpace =
      addSpaceBefore && before.length > 0 && !/[\s\u3000]$/.test(before);
    const inserted = (needsSpace ? " " : "") + textToInsert;

    typingArea.value = before + inserted + after;
    const newPos = start + inserted.length;
    typingArea.setSelectionRange(newPos, newPos);
    typingArea.focus();
    lastLength = typingArea.value.length;
  };

  // ==================================================
  // ステータス表示
  // ==================================================
  const applyStatusStyle = (message, bgColor, borderColor) => {
    statusText.textContent = message;
    statusDiv.style.backgroundColor = bgColor;
    statusDiv.style.borderLeftColor = borderColor;
  };

  const refreshSpeakingStatus = () => {
    if (isSpeechLocked) {
      applyStatusStyle("ロック中", "#ffeeeeff", "#cc3344ff");
      return;
    }
    if (isSpeaking && currentSpeakingText) {
      applyStatusStyle(
        `発話中: 「${currentSpeakingText}」 (残りキュー: ${speechQueue.length}件)`,
        "#eeddeeff",
        "#33aa66ff",
      );
    } else {
      applyStatusStyle("残りキュー0件", "#eeddffff", "#0088ccff");
    }
  };

  const updateReadyStatus = () => {
    applyStatusStyle("ブラウザ音声合成 準備完了", "#eeffeeff", "#33aa66ff");
  };

  const updateErrorStatus = (message) => {
    applyStatusStyle(message, "#ffeeeeff", "#cc3344ff");
  };

  // ==================================================
  // 音声リスト・言語切り替え
  // ==================================================
  const findVoiceIndex = (voices, langCode) => {
    const normalized = langCode.toLowerCase();
    const defaultMatch = voices.findIndex(
      (v) => v.default && v.lang.toLowerCase().startsWith(normalized),
    );
    if (defaultMatch !== -1) {
      return defaultMatch;
    }
    return voices.findIndex((v) => v.lang.toLowerCase().startsWith(normalized));
  };

  const updateLanguageButton = (langCode) => {
    const isJa = langCode === "ja";
    toggleLangBtn.textContent = isJa ? "日本語" : "英語";
    toggleLangBtn.classList.toggle("lang-ja", isJa);
    toggleLangBtn.classList.toggle("lang-en", !isJa);
  };

  const loadVoices = () => {
    const voices = window.speechSynthesis.getVoices();
    speakerSelect.innerHTML = "";
    if (voices.length === 0) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "利用可能な音声を読み込み中...";
      speakerSelect.appendChild(option);
      applyStatusStyle("音声リストを読み込み中...", "#eeddffff", "#0088ccff");
      return;
    }
    voices.forEach((voice, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `${voice.name} (${voice.lang})`;
      speakerSelect.appendChild(option);
    });
    const defaultIndex = Math.max(findVoiceIndex(voices, "ja"), 0);
    speakerSelect.selectedIndex = defaultIndex;
    updateLanguageButton("ja");
    updateReadyStatus();
  };

  const selectLanguage = (langCode) => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      updateErrorStatus("利用可能な音声がありません。");
      return;
    }
    const targetIndex = findVoiceIndex(voices, langCode);
    if (targetIndex === -1) {
      const label = langCode.toLowerCase() === "ja" ? "日本語" : "英語";
      updateErrorStatus(`${label}の音声が見つかりません。`);
      return;
    }
    speakerSelect.selectedIndex = targetIndex;
    updateLanguageButton(langCode);
  };

  const toggleLanguage = () => {
    const voices = window.speechSynthesis.getVoices();
    const currentVoice = voices[speakerSelect.selectedIndex];
    const isJa = currentVoice?.lang.toLowerCase().startsWith("ja");
    selectLanguage(isJa ? "en" : "ja");
  };

  // ==================================================
  // カスタム定型文の読込・保存・書出・クリア
  // ==================================================
  const normalizePhraseList = (rawList) => {
    if (!Array.isArray(rawList)) {
      return [];
    }
    return rawList
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => item !== "");
  };

  const loadCustomPhrases = () => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_CUSTOM_PHRASES);
      return raw ? normalizePhraseList(JSON.parse(raw)) : [];
    } catch (error) {
      console.warn("カスタム定型文の読み込みに失敗しました:", error);
      return [];
    }
  };

  const saveCustomPhrases = (phrases) => {
    const normalized = normalizePhraseList(phrases);
    window.localStorage.setItem(
      STORAGE_KEY_CUSTOM_PHRASES,
      JSON.stringify(normalized),
    );
    return normalized;
  };

  let customPhrases = loadCustomPhrases();

  const getAllPhrases = () => [...texts, ...customPhrases];

  const getMaxCustomCount = () => {
    const fixedCount = texts.length;
    return Math.max(MAX_PAGES * ITEMS_PER_PAGE - fixedCount, 0);
  };

  const refreshPhraseViews = () => {
    renderPageButtons();
    renderPhraseSection();
  };

  const importCustomPhrasesFromFile = async (file) => {
    if (!file) {
      return;
    }
    try {
      if (file.size > MAX_IMPORT_FILE_SIZE) {
        throw new Error("ファイルサイズが大きすぎます（上限は1MBです）。");
      }

      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) {
        throw new Error("JSONのルートは配列（[...]）にしてください。");
      }

      const imported = normalizePhraseList(parsed);
      if (imported.length === 0) {
        throw new Error("有効な文字列の定型文がありません。");
      }

      const maxCustomCount = getMaxCustomCount();
      const trimmed = imported.slice(0, maxCustomCount);

      customPhrases = saveCustomPhrases(trimmed);
      currentPage = 0;
      isFreeTextHelperMode = false;
      refreshPhraseViews();

      if (imported.length > maxCustomCount) {
        applyStatusStyle(
          `上限（${maxCustomCount}件）を超えたため、先頭${maxCustomCount}件のみ読み込みました。`,
          "#fff8eeff",
          "#cc7700ff",
        );
      } else {
        applyStatusStyle(
          `カスタム定型文を${customPhrases.length}件読み込みました。`,
          "#eeffeeff",
          "#33aa66ff",
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "JSONの読み込みに失敗しました。";
      updateErrorStatus(`読込エラー: ${message}`);
    }
  };

  const exportCustomPhrasesToJson = async (
    filename = "custom-phrases.json",
  ) => {
    const jsonString = JSON.stringify(customPhrases, null, 2);

    if (window.isSecureContext && "showSaveFilePicker" in window) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [
            {
              description: "JSON ファイル",
              accept: { "application/json": [".json"] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(jsonString);
        await writable.close();
        applyStatusStyle(
          `カスタム定型文（${customPhrases.length}件）を保存しました。`,
          "#eeffeeff",
          "#33aa66ff",
        );
        return;
      } catch (err) {
        if (err?.name === "AbortError") {
          return;
        }
      }
    }

    const message =
      "お使いのブラウザの規定のダウンロード先に、JSONファイルとして書き出します。\n" +
      "（データは端末内のみで処理され、外部サーバーへの送信は一切行っておりません）\n\n" +
      "書き出しを実行しますか？";
    if (!window.confirm(message)) {
      return;
    }

    const blob = new Blob([jsonString], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    applyStatusStyle(
      `カスタム定型文（${customPhrases.length}件）を書き出しました。`,
      "#eeffeeff",
      "#33aa66ff",
    );
  };

  const clearCustomPhrases = () => {
    customPhrases = [];
    window.localStorage.removeItem(STORAGE_KEY_CUSTOM_PHRASES);
    currentPage = 0;
    refreshPhraseViews();
    applyStatusStyle(
      "保存されていたカスタム定型文をクリアしました。",
      "#eeddffff",
      "#0088ccff",
    );
  };

  // ==================================================
  // ロック制御
  // ==================================================
  const updateLockButton = () => {
    if (!lockBtn) {
      return;
    }
    lockBtn.setAttribute("aria-pressed", String(isSpeechLocked));
    lockBtn.textContent = isSpeechLocked ? "ロック解除" : "ロックする";
    lockBtn.classList.toggle("is-locked", isSpeechLocked);
  };

  const setSpeechLocked = (
    locked,
    { cancelCurrent = true, reason = "" } = {},
  ) => {
    isSpeechLocked = Boolean(locked);
    document.body.classList.toggle("is-speech-locked", isSpeechLocked);
    updateLockButton();

    if (isSpeechLocked) {
      if (cancelCurrent) {
        stopSpeech();
      }
      const suffix = reason ? `（${reason}）` : "";
      applyStatusStyle(`ロック中${suffix}`, "#ffeeeeff", "#cc3344ff");
    } else {
      refreshSpeakingStatus();
    }
  };

  const toggleSpeechLock = () => {
    setSpeechLocked(!isSpeechLocked, { cancelCurrent: true });
  };

  const handleVisibilityChange = () => {
    if (document.hidden && !isSpeechLocked) {
      setSpeechLocked(true, {
        cancelCurrent: true,
        reason: "画面非表示のため自動ロック",
      });
    }
  };

  // ==================================================
  // 読み上げキュー
  // ==================================================
  const speakNext = () => {
    if (speechQueue.length === 0) {
      isSpeaking = false;
      currentSpeakingText = "";
      if (pendingSuffix) {
        const nextText = pendingSuffix;
        pendingSuffix = "";
        speechQueue.push(nextText);
        speakNext();
        return;
      }
      refreshSpeakingStatus();
      return;
    }

    isSpeaking = true;
    const textToSpeak = speechQueue.shift();
    currentSpeakingText = textToSpeak;

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    const voices = window.speechSynthesis.getVoices();
    const selectedVoiceIndex = Number(speakerSelect.value);
    refreshSpeakingStatus();

    if (voices[selectedVoiceIndex]) {
      utterance.voice = voices[selectedVoiceIndex];
      utterance.lang = voices[selectedVoiceIndex].lang;
    }
    utterance.rate = Number(speedRange.value);

    const handleFinishedOrError = (event) => {
      if (event?.error === "canceled" || event?.error === "interrupted") {
        isSpeaking = false;
        currentSpeakingText = "";
        pendingSuffix = "";
        refreshSpeakingStatus();
        return;
      }
      speakNext();
    };

    utterance.onend = handleFinishedOrError;
    utterance.onerror = handleFinishedOrError;
    window.speechSynthesis.speak(utterance);
  };

  const enqueueSpeech = (text) => {
    if (isSpeechLocked) {
      applyStatusStyle(
        "ロック中のため読み上げません",
        "#ffeeeeff",
        "#cc3344ff",
      );
      return;
    }
    const normalizedText = text.trim();
    if (!normalizedText) {
      return;
    }
    speechQueue.push(normalizedText);
    if (!isSpeaking) {
      speakNext();
    } else {
      refreshSpeakingStatus();
    }
  };

  const enqueueWithSuffix = (suffixSpeak) => {
    if (isSpeechLocked) {
      applyStatusStyle(
        "ロック中のため読み上げません",
        "#ffeeeeff",
        "#cc3344ff",
      );
      return;
    }
    const cleanSuffix = (suffixSpeak ?? "").trim();
    if (!cleanSuffix) {
      return;
    }
    if (speechQueue.length > 0) {
      const lastIndex = speechQueue.length - 1;
      speechQueue[lastIndex] = `${speechQueue[lastIndex]}${cleanSuffix}`;
      refreshSpeakingStatus();
      return;
    }
    if (isSpeaking) {
      pendingSuffix = `${pendingSuffix}${cleanSuffix}`;
      return;
    }
    enqueueSpeech(cleanSuffix);
  };

  const stopSpeech = () => {
    speechQueue = [];
    isSpeaking = false;
    currentSpeakingText = "";
    pendingSuffix = "";
    window.speechSynthesis.cancel();
    refreshSpeakingStatus();
  };

  // ==================================================
  // イベントハンドラー
  // ==================================================
  const handleClear = () => {
    typingArea.value = "";
    lastLength = 0;
    pendingSuffix = "";
    typingArea.focus();
  };

  const handleTextInput = () => {
    if (typingArea.value === "") {
      lastLength = 0;
      pendingSuffix = "";
    }
  };

  const handleCompositionEnd = (event) => {
    const confirmedText = event.data?.trim() ?? "";
    if (confirmedText) {
      enqueueSpeech(confirmedText);
    }
    lastLength = typingArea.value.length;
  };

  const handleKeyDown = (event) => {
    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      if (event.key >= "1" && event.key <= "9") {
        event.preventDefault();
        selectPage(Number(event.key) - 1);
        return;
      }
      if (event.key === "0") {
        event.preventDefault();
        selectPage(9);
        return;
      }
      if (event.key.toLowerCase() === "l") {
        event.preventDefault();
        toggleSpeechLock();
        return;
      }
    }

    if (event.key !== "Enter" || event.isComposing) {
      return;
    }
    const currentText = typingArea.value;
    const newText = currentText.substring(lastLength).trim();
    if (newText) {
      enqueueSpeech(newText);
    }
    lastLength = currentText.length;
  };

  const handleSpeedChange = () => {
    speedValue.textContent = Number(speedRange.value).toFixed(1);
  };

  // ==================================================
  // 定型文追加モーダル制御
  // ==================================================
  const openAddPhraseModal = () => {
    if (!phraseModalBackdrop) {
      return;
    }
    phraseModalMsg.textContent = "";
    newPhraseInput.value = "";
    phraseModalBackdrop.hidden = false;
    renderCustomPhraseList();
    newPhraseInput.focus();
  };

  const closeAddPhraseModal = () => {
    if (!phraseModalBackdrop) {
      return;
    }
    phraseModalBackdrop.hidden = true;
    phraseModalMsg.textContent = "";
    newPhraseInput.value = "";
    openAddPhraseModalBtn?.focus();
  };

  const handleConfirmAddPhrase = () => {
    const phrase = newPhraseInput?.value.trim() ?? "";

    /*
    if (!phrase) {
      phraseModalMsg.textContent = "定型文を入力してください。";
      newPhraseInput?.focus();
      return;
    }
    */

    const maxCustomCount = getMaxCustomCount();
    if (customPhrases.length >= maxCustomCount) {
      phraseModalMsg.textContent = `登録上限（${maxCustomCount}件）に達しているため、これ以上追加できません。`;
      newPhraseInput?.focus();
      return;
    }

    customPhrases = saveCustomPhrases([...customPhrases, phrase]);
    const targetPage = Math.min(
      Math.max(0, Math.ceil(getAllPhrases().length / ITEMS_PER_PAGE) - 1),
      MAX_PAGES - 1,
    );
    isFreeTextHelperMode = false;
    selectPage(targetPage);
    closeAddPhraseModal();
    applyStatusStyle(
      `定型文「${phrase}」を追加しました。`,
      "#eeffeeff",
      "#33aa66ff",
    );
  };

  const renderCustomPhraseList = () => {
    if (!customPhraseList || !customPhraseCount) {
      return;
    }

    const maxCustomCount = getMaxCustomCount();
    const isFull = customPhrases.length >= maxCustomCount;
    customPhraseCount.textContent = `${customPhrases.length} / ${maxCustomCount}件`;

    if (phraseModalMsg) {
      phraseModalMsg.textContent = isFull
        ? `登録上限（${maxCustomCount}件）に達しています。追加するには下のリストから削除してください。`
        : "";
    }

    customPhraseList.innerHTML = "";
    if (customPhrases.length === 0) {
      const emptyItem = document.createElement("li");
      emptyItem.className = "customPhraseEmpty";
      emptyItem.textContent = "追加済みのカスタム定型文はありません。";
      customPhraseList.appendChild(emptyItem);
      return;
    }

    customPhrases.forEach((phrase, index) => {
      const li = document.createElement("li");
      li.className = "customPhraseItem";

      const span = document.createElement("span");
      span.className = "customPhraseText";
      span.textContent = phrase;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "deleteCustomPhraseBtn";
      delBtn.textContent = "削除";
      delBtn.addEventListener("click", () => deleteCustomPhraseAt(index));

      li.appendChild(span);
      li.appendChild(delBtn);
      customPhraseList.appendChild(li);
    });
  };

  const deleteCustomPhraseAt = (targetIndex) => {
    if (targetIndex < 0 || targetIndex >= customPhrases.length) {
      return;
    }
    const removedPhrase = customPhrases[targetIndex];
    customPhrases = saveCustomPhrases(
      customPhrases.filter((_, idx) => idx !== targetIndex),
    );

    const maxPageIndex = Math.max(0, getTotalPages() - 1);
    currentPage = Math.min(currentPage, maxPageIndex);
    refreshPhraseViews();
    renderCustomPhraseList();

    applyStatusStyle(
      `定型文「${removedPhrase}」を削除しました。`,
      "#eeddffff",
      "#0088ccff",
    );
  };

  // ==================================================
  // 定型文・補助語句・自由文モード描画
  // ==================================================
  const getTotalPages = () => {
    const pages = Math.ceil(getAllPhrases().length / ITEMS_PER_PAGE);
    return Math.min(Math.max(pages, 1), MAX_PAGES);
  };

  const formatPhraseLabel = (phrase) => {
    if (!phrase) {
      return "";
    }
    if (phrase.length < 15) {
      return phrase;
    }
    return `${phrase.slice(0, 7)}…${phrase.slice(-4)}`;
  };

  const syncFreeTextModeUi = () => {
    phraseSection?.classList.toggle(
      "is-free-helper-mode",
      isFreeTextHelperMode,
    );
    if (freeTextHelperBtn) {
      freeTextHelperBtn.classList.toggle("is-active", isFreeTextHelperMode);
      freeTextHelperBtn.setAttribute(
        "aria-pressed",
        String(isFreeTextHelperMode),
      );
    }
  };

  const renderFreeTextHelperButtons = () => {
    phraseList.innerHTML = "";
    if (quickList) {
      quickList.innerHTML = "";
    }

    freeTextHelperWords.forEach((word) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "phraseBtn helperBtn";
      button.textContent = word;
      button.addEventListener("click", () => {
        insertTextAtCursor(word, { addSpaceBefore: false });
        enqueueWithSuffix(helperSpeakMap[word] ?? word);
      });
      phraseList.appendChild(button);
    });
  };

  const renderPhraseButtons = () => {
    phraseList.innerHTML = "";
    const allPhrases = getAllPhrases();
    const startIndex = currentPage * ITEMS_PER_PAGE;
    const pageItems = allPhrases.slice(startIndex, startIndex + ITEMS_PER_PAGE);

    while (pageItems.length < ITEMS_PER_PAGE) {
      pageItems.push("");
    }

    pageItems.forEach((phrase) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "phraseBtn";

      const label = document.createElement("span");
      label.className = "phraseLabel";

      if (!phrase) {
        button.disabled = true;
      } else {
        button.title = phrase;
        button.dataset.fullPhrase = phrase;
        if (phrase.length >= 15) {
          button.classList.add("is-long");
        }
      }

      label.textContent = formatPhraseLabel(phrase);
      button.appendChild(label);

      button.addEventListener("click", () => {
        if (!phrase) {
          return;
        }
        insertTextAtCursor(phrase, { addSpaceBefore: true });
        enqueueSpeech(phrase);
      });

      phraseList.appendChild(button);
    });
  };

  const renderQuickButtons = () => {
    if (!quickList) {
      return;
    }
    quickList.innerHTML = "";

    quickWords.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quickBtn";
      btn.textContent = item.label;
      btn.addEventListener("click", () => {
        insertTextAtCursor(item.insert, { addSpaceBefore: false });
        if (item.speak) {
          enqueueWithSuffix(item.speak);
        }
      });
      quickList.appendChild(btn);
    });
  };

  const renderPhraseSection = () => {
    syncFreeTextModeUi();
    if (isFreeTextHelperMode) {
      renderFreeTextHelperButtons();
      return;
    }
    renderPhraseButtons();
    renderQuickButtons();
  };

  const renderPageButtons = () => {
    pageBtnList.innerHTML = "";
    const totalPages = getTotalPages();

    for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pageBtn";
      button.textContent = String(pageIndex + 1);

      if (!isFreeTextHelperMode && pageIndex === currentPage) {
        button.classList.add("is-active");
      }
      if (pageIndex >= totalPages) {
        button.disabled = true;
      }

      button.addEventListener("click", () => {
        isFreeTextHelperMode = false;
        selectPage(pageIndex);
      });
      pageBtnList.appendChild(button);
    }
  };

  const selectPage = (pageIndex) => {
    const totalPages = getTotalPages();
    if (pageIndex < 0 || pageIndex >= totalPages) {
      return;
    }
    currentPage = pageIndex;
    refreshPhraseViews();
  };

  // ==================================================
  // 初期化・イベント登録
  // ==================================================
  clearBtn?.addEventListener("click", handleClear);
  stopBtn?.addEventListener("click", stopSpeech);
  lockBtn?.addEventListener("click", toggleSpeechLock);
  toggleLangBtn?.addEventListener("click", toggleLanguage);
  speedRange?.addEventListener("input", handleSpeedChange);
  typingArea?.addEventListener("input", handleTextInput);
  typingArea?.addEventListener("compositionend", handleCompositionEnd);
  typingArea?.addEventListener("keydown", handleKeyDown);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  freeTextHelperBtn?.addEventListener("click", () => {
    isFreeTextHelperMode = !isFreeTextHelperMode;
    renderPhraseSection();
  });

  openAddPhraseModalBtn?.addEventListener("click", openAddPhraseModal);
  cancelPhraseModalBtn?.addEventListener("click", closeAddPhraseModal);
  confirmAddPhraseBtn?.addEventListener("click", handleConfirmAddPhrase);
  clearCustomPhrasesBtn?.addEventListener("click", clearCustomPhrases);
  exportJsonBtn?.addEventListener("click", () => exportCustomPhrasesToJson());
  importJsonBtn?.addEventListener("click", () => {
    importJsonInput.value = "";
    importJsonInput.click();
  });
  importJsonInput?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    importCustomPhrasesFromFile(file);
  });

  phraseModalBackdrop?.addEventListener("click", (event) => {
    if (event.target === phraseModalBackdrop) {
      closeAddPhraseModal();
    }
  });
  newPhraseInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      handleConfirmAddPhrase();
    }
  });

  window.speechSynthesis?.addEventListener("voiceschanged", loadVoices);

  handleSpeedChange();
  updateLockButton();
  loadVoices();
  refreshPhraseViews();

  // ==================================================
  // 初期化
  // ==================================================

  const initialize = () => {
    if (!("speechSynthesis" in window)) {
      updateErrorStatus("このブラウザは音声合成に対応していません。");
      return;
    }

    renderPageButtons();
    renderPhraseButtons();
    renderQuickButtons();
    toggleSpeechLock();
    updateLockButton();
    lockBtn?.addEventListener("click", toggleSpeechLock);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    clearBtn.addEventListener("click", handleClear);
    stopBtn.addEventListener("click", stopSpeech);
    typingArea.addEventListener("input", handleTextInput);
    typingArea.addEventListener("compositionend", handleCompositionEnd);
    typingArea.addEventListener("keydown", handleKeyDown);
    speedRange.addEventListener("input", handleSpeedChange);
    toggleLangBtn.addEventListener("click", toggleLanguage);

    if (importJsonBtn && importJsonInput) {
      importJsonBtn.addEventListener("click", () => {
        importJsonInput.value = "";
        importJsonInput.click();
      });
      importJsonInput.addEventListener("change", async (event) => {
        const file = event.target.files?.[0];
        await importCustomPhrasesFromFile(file);
      });
    }

    exportJsonBtn?.addEventListener("click", () => {
      exportCustomPhrasesToJson();
    });

    clearCustomPhrasesBtn?.addEventListener("click", () => {
      clearCustomPhrases();
    });

    openAddPhraseModalBtn?.addEventListener("click", openAddPhraseModal);
    cancelPhraseModalBtn?.addEventListener("click", closeAddPhraseModal);
    confirmAddPhraseBtn?.addEventListener("click", handleConfirmAddPhrase);

    phraseModalBackdrop?.addEventListener("click", (event) => {
      if (event.target === phraseModalBackdrop) {
        closeAddPhraseModal();
      }
    });

    newPhraseInput?.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeAddPhraseModal();
        return;
      }
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        handleConfirmAddPhrase();
      }
    });

    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    }
    handleSpeedChange();
  };

  initialize();
})();

/*** End of JS ***/
