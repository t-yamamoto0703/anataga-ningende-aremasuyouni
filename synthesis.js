"use strict";

(() => {
  // ==================================================
  // DOM要素
  // ==================================================

  const clearBtn = document.querySelector(".clearBtn");
  const stopBtn = document.querySelector(".stopBtn");
  const pageBtnList = document.querySelector(".pageBtnList");
  const phraseList = document.querySelector(".phraseList");
  const typingArea = document.querySelector(".typingArea");
  const statusDiv = document.querySelector(".statusDiv");
  const statusText = document.querySelector(".statusText");
  const speakerSelect = document.querySelector(".speakerSelect");
  const speedRange = document.querySelector(".speedRange");
  const speedValue = document.querySelector(".speedValue");
  const toggleLangBtn = document.querySelector(".toggleLangBtn");

  // ==================================================
  // 定数・定型文データ・状態
  // ==================================================

  const ITEMS_PER_PAGE = 12;
  const MAX_PAGES = 10;

  // 10個ごとに1ページ〜10ページへ割り当て（最大100個）
  const texts = [
    // 1ページ目：基本文
    "はい",
    "いいえ",
    "承知いたしました",
    "少々お待ち下さい",
    "おはようございます",
    "よろしくお願いします",
    "ありがとうございます",
    "ありがとうございました",
    "お疲れさまです",
    "お疲れさまでした",
    "失礼します",
    "失礼しました",

    // 2ページ目：
    "申し訳ありません",
    "大丈夫です",
    "確認します",
    "難しいです",
    "無理です",
    "違います",
    "ただいまお時間よろしいでしょうか",
    "退勤チェックをお願いします",
  ];

  let speechQueue = [];
  let isSpeaking = false;
  let currentSpeakingText = "";
  let lastLength = 0;
  let currentPage = 0;

  // ==================================================
  // ステータス表示
  // ==================================================

  const applyStatusStyle = (message, bgColor, borderColor) => {
    statusText.textContent = message;
    statusDiv.style.backgroundColor = bgColor;
    statusDiv.style.borderLeftColor = borderColor;
  };

  const refreshSpeakingStatus = () => {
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
  // 音声リスト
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

  // ==================================================
  // 言語切り替え
  // ==================================================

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
  // 定型文ページ切り替え・ボタン描画
  // ==================================================

  const getTotalPages = () => {
    const pages = Math.ceil(texts.length / ITEMS_PER_PAGE);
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
    const startIndex = currentPage * ITEMS_PER_PAGE;
    const pageItems = texts.slice(startIndex, startIndex + ITEMS_PER_PAGE);

    pageItems.forEach((phrase) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "phraseBtn";
      if (phrase.length >= 12) {
        button.classList.add("is-long");
      }
      button.textContent = phrase;
      button.addEventListener("click", () => {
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

  // ==================================================
  // 読み上げキュー
  // ==================================================

  const speakNext = () => {
    if (speechQueue.length === 0) {
      isSpeaking = false;
      currentSpeakingText = "";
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
    }
    utterance.rate = Number(speedRange.value);
    utterance.onend = () => {
      speakNext();
    };
    utterance.onerror = (event) => {
      if (event.error === "canceled" || event.error === "interrupted") {
        isSpeaking = false;
        currentSpeakingText = "";
        refreshSpeakingStatus();
        return;
      }
      speakNext();
    };
    window.speechSynthesis.speak(utterance);
  };

  const enqueueSpeech = (text) => {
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

  const stopSpeech = () => {
    speechQueue = [];
    isSpeaking = false;
    currentSpeakingText = "";
    window.speechSynthesis.cancel();
    refreshSpeakingStatus();
  };

  // ==================================================
  // イベントハンドラー
  // ==================================================

  const handleClear = () => {
    typingArea.value = "";
    lastLength = 0;
    typingArea.focus();
  };

  const handleTextInput = () => {
    if (typingArea.value === "") {
      lastLength = 0;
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
    // Alt + 1〜0 で定型文ページを切り替え（0は10ページ目）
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
  // 初期化
  // ==================================================

  const initialize = () => {
    if (!("speechSynthesis" in window)) {
      updateErrorStatus("このブラウザは音声合成に対応していません。");
      return;
    }
    renderPageButtons();
    renderPhraseButtons();
    clearBtn.addEventListener("click", handleClear);
    stopBtn.addEventListener("click", stopSpeech);
    typingArea.addEventListener("input", handleTextInput);
    typingArea.addEventListener("compositionend", handleCompositionEnd);
    typingArea.addEventListener("keydown", handleKeyDown);
    speedRange.addEventListener("input", handleSpeedChange);
    toggleLangBtn.addEventListener("click", toggleLanguage);
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    }
    handleSpeedChange();
  };
  initialize();
})();

/*** End of JS ***/
