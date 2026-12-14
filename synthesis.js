"use strict";

(() => {
  // ==================================================
  // DOM要素
  // ==================================================

  const clearBtn = document.querySelector(".clearBtn");
  const stopBtn = document.querySelector(".stopBtn");
  const lockBtn = document.querySelector(".lockBtn");
  const pageBtnList = document.querySelector(".pageBtnList");
  const phraseList = document.querySelector(".phraseList");
  const quickList = document.querySelector(".quickList");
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

  // ==================================================
  // 定数・定型文・補助語句データ・ストレージキー
  // ==================================================
  const ITEMS_PER_PAGE = 9;
  const MAX_PAGES = 10;

  const texts = [
    // 1ページ目：挨拶文
    "おはようございます",
    "よろしくお願いします",
    "お疲れさまです",

    "ありがとうございます",
    "ありがとうございました",
    "お疲れさまでした",

    "失礼します",
    "失礼しました",
    "お先に失礼します",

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

    "ただいまお時間よろしいでしょうか",
    "",
    "",
  ];

  // 右側に常備する固定ボタン（3行 × 4列 = 12語）
  // label: ボタン表示 / insert: テキスト欄への追記 / speak: 語尾につける発音
  const quickWords = [
    // 1段目
    { label: "は", insert: "は", speak: "わ" },
    { label: "を", insert: "を", speak: "お" },
    { label: "て", insert: "て", speak: "て" },
    { label: "、", insert: "、", speak: "" },

    // 2段目
    { label: "が", insert: "が", speak: "が" },
    { label: "に", insert: "に", speak: "に" },
    { label: "です", insert: "です", speak: "です" },
    { label: "か", insert: "か", speak: "か" },

    // 3段目
    { label: "の", insert: "の", speak: "の" },
    { label: "で", insert: "で", speak: "で" },
    { label: "ます", insert: "ます", speak: "ます" },
    { label: "ね", insert: "ね", speak: "ね" },
  ];

  const STORAGE_KEY_CUSTOM_PHRASES = "customPhrases_v1"; // v1は形式を変更した場合の衝突回避
  //　"customPhrases_v1" をあちこちに直書きするとバグの温床になるので定数化

  // ==================================================
  // 状態変数
  // ==================================================

  let speechQueue = [];
  let isSpeaking = false;
  let currentSpeakingText = "";
  let pendingSuffix = ""; // 現在発音中の文節の後ろにつなげる語尾
  let lastLength = 0;
  let currentPage = 0;
  let isSpeechLocked = false;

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
    const prefix = needsSpace ? " " : "";
    const inserted = prefix + textToInsert;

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
      applyStatusStyle("発声ロック中", "#ffeeeeff", "#cc3344ff");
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
    const normalizedLangCode = langCode.toLowerCase();
    let index = voices.findIndex(
      (voice) =>
        voice.default &&
        voice.lang.toLowerCase().startsWith(normalizedLangCode),
    );
    if (index === -1) {
      index = voices.findIndex((voice) =>
        voice.lang.toLowerCase().startsWith(normalizedLangCode),
      );
    }
    return index;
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
    let defaultIndex = findVoiceIndex(voices, "ja");
    if (defaultIndex === -1) {
      defaultIndex = 0;
    }
    speakerSelect.selectedIndex = defaultIndex;
    updateLanguageButton("ja");
    updateReadyStatus();
  };

  const updateLanguageButton = (langCode) => {
    if (langCode === "ja") {
      toggleLangBtn.textContent = "日本語";
      toggleLangBtn.classList.remove("lang-en");
      toggleLangBtn.classList.add("lang-ja");
    } else {
      toggleLangBtn.textContent = "英語";
      toggleLangBtn.classList.remove("lang-ja");
      toggleLangBtn.classList.add("lang-en");
    }
  };

  const selectLanguage = (langCode) => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      updateErrorStatus("利用可能な音声がありません。");
      return;
    }
    const targetIndex = findVoiceIndex(voices, langCode);
    if (targetIndex === -1) {
      const languageName = langCode.toLowerCase() === "ja" ? "日本語" : "英語";
      updateErrorStatus(`${languageName}の音声が見つかりません。`);
      return;
    }
    speakerSelect.selectedIndex = targetIndex;
    updateLanguageButton(langCode);
  };

  const toggleLanguage = () => {
    const voices = window.speechSynthesis.getVoices();
    const currentVoice = voices[speakerSelect.selectedIndex];
    if (currentVoice && currentVoice.lang.toLowerCase().startsWith("ja")) {
      selectLanguage("en");
    } else {
      selectLanguage("ja");
    }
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
      if (!raw) {
        return [];
      }
      return normalizePhraseList(JSON.parse(raw));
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

  const getAllPhrases = () => {
    return [...texts, ...customPhrases];
  };

  const importCustomPhrasesFromFile = async (file) => {
    if (!file) {
      return;
    }
    try {
      const jsonText = await file.text();
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed)) {
        throw new Error("JSONのルートは配列（[...]）にしてください。");
      }

      const imported = normalizePhraseList(parsed);
      if (imported.length === 0) {
        throw new Error("有効な文字列の定型文がありません。");
      }

      customPhrases = saveCustomPhrases(imported);
      currentPage = 0;
      renderPageButtons();
      renderPhraseButtons();
      applyStatusStyle(
        `カスタム定型文を${customPhrases.length}件読み込み、保存しました。`,
        "#eeffeeff",
        "#33aa66ff",
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "JSONの読み込みに失敗しました。";
      updateErrorStatus(`読込エラー: ${message}`);
    }
  };

  const exportCustomPhrasesToJson = (filename = "custom-phrases.json") => {
    const jsonString = JSON.stringify(customPhrases, null, 2);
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

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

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
    renderPageButtons();
    renderPhraseButtons();
    applyStatusStyle(
      "保存されていたカスタム定型文をクリアしました。",
      "#eeddffff",
      "#0088ccff",
    );
  };

  // ==================================================
  // 発声ロック制御
  // ==================================================

  const updateLockButton = () => {
    if (!lockBtn) {
      return;
    }
    lockBtn.setAttribute("aria-pressed", String(isSpeechLocked));
    if (isSpeechLocked) {
      lockBtn.textContent = "発声ロック: ON（解除して使用）";
      lockBtn.classList.add("is-locked");
    } else {
      lockBtn.textContent = "発声ロック: OFF";
      lockBtn.classList.remove("is-locked");
    }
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
      applyStatusStyle(`発声ロック中${suffix}`, "#ffeeeeff", "#cc3344ff");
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
      if (
        event &&
        (event.error === "canceled" || event.error === "interrupted")
      ) {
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
        "発声ロック中のため読み上げません",
        "#ffeeeeff",
        "#cc3344ff",
      );
      return;
    }
    const normalizedText = text.trim();
    if (normalizedText === "") {
      return;
    }
    speechQueue.push(normalizedText);
    if (!isSpeaking) {
      speakNext();
    } else {
      refreshSpeakingStatus();
    }
  };

  // 補助語句を「今発話中／キュー待ちの文節」にだけつなげる（完了済み文節にはつなげない）
  const enqueueWithSuffix = (suffixSpeak) => {
    if (isSpeechLocked) {
      applyStatusStyle(
        "発声ロック中のため読み上げません",
        "#ffeeeeff",
        "#cc3344ff",
      );
      return;
    }
    const cleanSuffix = (suffixSpeak ?? "").trim();
    if (cleanSuffix === "") {
      return;
    }

    // まだ発話が始まっていないキュー末尾がある場合は、そこに直接くっつける
    if (speechQueue.length > 0) {
      const lastIndex = speechQueue.length - 1;
      speechQueue[lastIndex] = `${speechQueue[lastIndex]}${cleanSuffix}`;
      refreshSpeakingStatus();
      return;
    }

    // 発話中の場合は、発話中の文節を繰り返さず「追加語尾」だけを貯める
    if (isSpeaking) {
      pendingSuffix = `${pendingSuffix}${cleanSuffix}`;
      return;
    }

    // 発話中でもキュー待ちでもない場合は単体で読む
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
    if (confirmedText !== "") {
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
    if (newText !== "") {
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
    if (!phrase) {
      phraseModalMsg.textContent = "定型文を入力してください。";
      newPhraseInput?.focus();
      return;
    }

    const allPhrases = getAllPhrases();
    if (allPhrases.includes(phrase)) {
      phraseModalMsg.textContent = "すでに同じ定型文があります。";
      newPhraseInput?.focus();
      return;
    }

    customPhrases = saveCustomPhrases([...customPhrases, phrase]);
    const targetPage = Math.min(
      Math.max(0, Math.ceil(getAllPhrases().length / ITEMS_PER_PAGE) - 1),
      MAX_PAGES - 1,
    );
    selectPage(targetPage);
    closeAddPhraseModal();
    applyStatusStyle(
      `定型文「${phrase}」を追加しました。`,
      "#eeffeeff",
      "#33aa66ff",
    );
  };

  const customPhraseCount = document.querySelector(".customPhraseCount");
  const customPhraseList = document.querySelector(".customPhraseList");

  const renderCustomPhraseList = () => {
    if (!customPhraseList || !customPhraseCount) {
      return;
    }
    customPhraseCount.textContent = `${customPhrases.length}件`;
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
      delBtn.addEventListener("click", () => {
        deleteCustomPhraseAt(index);
      });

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
    const nextPhrases = customPhrases.filter((_, idx) => idx !== targetIndex);

    customPhrases = saveCustomPhrases(nextPhrases);

    const maxPageIndex = Math.max(0, getTotalPages() - 1);
    const nextPage = Math.min(currentPage, maxPageIndex);
    currentPage = nextPage;
    renderPageButtons();
    renderPhraseButtons();
    renderCustomPhraseList();

    applyStatusStyle(
      `定型文「${removedPhrase}」を削除しました。`,
      "#eeddffff",
      "#0088ccff",
    );
  };

  // ==================================================
  // 定型文・補助語句ボタン描画
  // ==================================================

  const getTotalPages = () => {
    const allPhrases = getAllPhrases();
    const pages = Math.ceil(allPhrases.length / ITEMS_PER_PAGE);
    return Math.min(Math.max(pages, 1), MAX_PAGES);
  };

  const renderPageButtons = () => {
    pageBtnList.innerHTML = "";
    const totalPages = getTotalPages();

    for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pageBtn";
      button.textContent = String(pageIndex + 1);

      if (pageIndex === currentPage) {
        button.classList.add("is-active");
      }
      if (pageIndex >= totalPages) {
        button.disabled = true;
      }

      button.addEventListener("click", () => {
        selectPage(pageIndex);
      });
      pageBtnList.appendChild(button);
    }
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
      if (!phrase) {
        button.disabled = true;
      }
      if (phrase.length >= 12) {
        button.classList.add("is-long");
      }
      button.textContent = phrase;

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
  const selectPage = (pageIndex) => {
    const totalPages = getTotalPages();
    if (pageIndex < 0 || pageIndex >= totalPages) {
      return;
    }
    currentPage = pageIndex;
    renderPageButtons();
    renderPhraseButtons();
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
