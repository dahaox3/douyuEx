const repeatedDanmakuMaxSeconds = 300;
const repeatedDanmakuStageSelector = ".danmu-fbb2a3";
const repeatedDanmakuGroups = new Map();
const repeatedDanmakuNodes = new WeakMap();
const repeatedDanmakuOriginalFontSizeMap = new WeakMap();

let isRemoveRepeatedDanmaku = getLocalIsRemoveRepeatedDanmaku();
let repeatedDanmakuSeconds = getLocalRepeatedDanmakuSeconds();
let isEnlargeDanmaku = getLocalIsEnlargeDanmaku();
let repeatedDanmakuSetupTimer = null;
let repeatedDanmakuCleanupTimer = null;
let repeatedDanmakuDomHook = null;

function initPkg_Shield_RemoveRepeatedDanmaku() {
  const shieldTool = document.getElementsByClassName("FilterKeywords")[0];
  shieldTool.insertAdjacentHTML(
    "afterbegin",
    `<div class="FilterSwitchStatus" id="ex-removeRepeatedDanmaku">
    <h3>屏蔽重复弹幕</h3>
    <div>
      <span class="FilterSwitchStatus-status ${isRemoveRepeatedDanmaku ? "is-checked" : "is-noChecked"}">${isRemoveRepeatedDanmaku ? "已开启" : "未开启"}</span>
      <span class="FilterSwitchStatus-switch ${isRemoveRepeatedDanmaku ? "is-checked" : "is-noChecked"}">
        <span class="FilterSwitchStatus-switch-inner"></span>
      </span>
    </div>
  </div>
  <p class="FilterKeywords-intelligentText" style="display: flex; align-items: center;justify-content: space-between;">
    <span>
      <input type="number" id="ex-repeatedDanmakuSeconds" min="1" max="${repeatedDanmakuMaxSeconds}" value="${repeatedDanmakuSeconds}" style="width: 38px; height: 14px; text-align: center;" />
      <span>秒内重复的弹幕只显示一次</span>
    </span>
    <label style="margin-left: 10px;display: inline-flex; align-items: center;">
      <input type="checkbox" id="ex-enlargeDanmaku" ${isEnlargeDanmaku ? "checked" : ""} style="margin-right: 4px;" />
      放大重复弹幕
    </label>
  </p>`
  );

  const dom = document.getElementById("ex-removeRepeatedDanmaku");
  const statusSpan = dom.querySelector(".FilterSwitchStatus-status");
  const switchSpan = dom.querySelector(".FilterSwitchStatus-switch");
  const secondsInput = document.getElementById("ex-repeatedDanmakuSeconds");
  const enlargeCheckbox = document.getElementById("ex-enlargeDanmaku");

  // 阻止输入框和checkbox点击事件冒泡
  secondsInput.addEventListener("click", (e) => {
    e.stopPropagation();
  });
  enlargeCheckbox.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // 输入框值改变事件
  secondsInput.addEventListener("input", () => {
    let value = parseInt(secondsInput.value, 10);
    if (isNaN(value) || value < 1) {
      value = 1;
      secondsInput.value = 1;
    } else if (value > repeatedDanmakuMaxSeconds) {
      value = repeatedDanmakuMaxSeconds;
      secondsInput.value = value;
    }
    repeatedDanmakuSeconds = value;
    setLocalRepeatedDanmakuSeconds(value);

    // 如果功能已开启，需要重启以应用新设置
    if (isRemoveRepeatedDanmaku) {
      stopRepeatedDanmaku();
      removeRepeatedDanmaku();
    }
  });

  // checkbox改变事件
  enlargeCheckbox.addEventListener("change", () => {
    isEnlargeDanmaku = enlargeCheckbox.checked;
    setLocalIsEnlargeDanmaku(isEnlargeDanmaku);
  });

  dom.addEventListener("click", () => {
    isRemoveRepeatedDanmaku = !isRemoveRepeatedDanmaku;
    if (isRemoveRepeatedDanmaku) {
      removeRepeatedDanmaku();
      statusSpan.className = statusSpan.className.replace("is-noChecked", "is-checked");
      statusSpan.textContent = "已开启";
      switchSpan.className = switchSpan.className.replace("is-noChecked", "is-checked");
    } else {
      stopRepeatedDanmaku();
      StyleHook_remove("Ex_Style_RemoveRepeatedDanmaku_Count");
      statusSpan.className = statusSpan.className.replace("is-checked", "is-noChecked");
      statusSpan.textContent = "未开启";
      switchSpan.className = switchSpan.className.replace("is-checked", "is-noChecked");
    }
    saveRemoveRepeatedDanmaku();
  });
}

function removeRepeatedDanmaku() {
  // 添加计数显示和动画的样式
  StyleHook_set(
    "Ex_Style_RemoveRepeatedDanmaku_Count",
    `
    /* 弹幕计数显示样式 */
    [data-repeat-count]::before {
      content: "x" attr(data-repeat-count);
      font-weight: bold;
      display: inline-block;
      position: absolute;
      right: -18px;
      bottom: 0;
      font-size: 16px;
      font-family: "Helvetica Neue",Helvetica,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","微软雅黑",Arial,sans-serif;
      color: inherit;
    }
    
    /* 计数跳动动画 */
    @keyframes danmaku-combo-bounce {
      0% {
        transform: scale(1);
      }
      50% {
        transform: scale(1.5);
      }
      100% {
        transform: scale(1);
      }
    }
    
    /* 应用动画的类 */
    .danmaku-combo-animation::before {
      animation: danmaku-combo-bounce 0.2s ease-out;
    }
    `
  );

  const watchStage = () => {
    if (!document.querySelector(repeatedDanmakuStageSelector)) return;
    clearInterval(repeatedDanmakuSetupTimer);
    repeatedDanmakuSetupTimer = null;
    repeatedDanmakuDomHook = new DomHook(repeatedDanmakuStageSelector, false, handleRepeatedDanmakuMutations);
    repeatedDanmakuCleanupTimer = setInterval(cleanupExpiredRepeatedDanmaku, 20000);
  };

  watchStage();
  if (!repeatedDanmakuDomHook) {
    repeatedDanmakuSetupTimer = setInterval(watchStage, 1000);
  }
}

function handleRepeatedDanmakuMutations(mutations) {
  if (!isRemoveRepeatedDanmaku) return;
  const now = Date.now();
  for (const mutation of mutations) {
    for (const dom of mutation.removedNodes) {
      const group = repeatedDanmakuNodes.get(dom)?.group;
      if (group?.firstDom === dom && !dom.isConnected) {
        group.firstDom = null;
      }
    }
    for (const dom of mutation.addedNodes) {
      if (dom.nodeType === Node.ELEMENT_NODE && dom.parentNode === mutation.target) {
        mergeRepeatedDanmaku(dom, now);
      }
    }
  }
}

function mergeRepeatedDanmaku(dom, now) {
  if (dom.querySelector(`:scope > ${clickableDanmakuAdTextSelector}`)) return;
  const body = dom.querySelector('.customBarrage, [class*="super-text-"], [class*="textWrap-"]');
  const text = (body || dom).textContent.trim();
  if (!text) return;

  // 播放器重绘同一条弹幕时可能会替换节点。
  const id = dom.getAttribute("data-comment-uuid") || repeatedDanmakuNodes.get(dom)?.id || Symbol();
  let group = repeatedDanmakuGroups.get(text);
  if (!group || now >= group.expiresAt) {
    group = {
      firstId: id,
      firstDom: null,
      ids: new Set([id]),
      count: 1,
      expiresAt: now + repeatedDanmakuSeconds * 1000,
      updatePending: false,
    };
    repeatedDanmakuGroups.set(text, group);
  }
  repeatedDanmakuNodes.set(dom, { id, group });

  if (id === group.firstId && (!group.firstDom?.isConnected || group.firstDom === dom)) {
    dom.classList.remove("repeated-danmaku");
    group.firstDom = dom;
    updateRepeatedDanmakuCount(text, group);
    return;
  }

  dom.classList.add("repeated-danmaku");
  if (group.ids.has(id)) return;
  group.ids.add(id);
  group.count++;
  updateRepeatedDanmakuCount(text, group);
}

function updateRepeatedDanmakuCount(text, group) {
  if (!isEnlargeDanmaku || group.count < 2 || !group.firstDom?.isConnected || group.updatePending) return;
  group.updatePending = true;
  requestAnimationFrame(() => {
    group.updatePending = false;
    const dom = group.firstDom;
    if (!isEnlargeDanmaku || !dom?.isConnected || repeatedDanmakuGroups.get(text) !== group) return;

    if (!repeatedDanmakuOriginalFontSizeMap.has(dom)) {
      const fontSize = parseFloat(window.getComputedStyle(dom).fontSize) || 20;
      repeatedDanmakuOriginalFontSizeMap.set(dom, fontSize);
    }
    const baseFontSize = repeatedDanmakuOriginalFontSizeMap.get(dom);
    dom.style.fontSize = Math.min(baseFontSize + (group.count - 1) * 2, 40) + "px";
    dom.setAttribute("data-repeat-count", group.count);
    dom.classList.remove("danmaku-combo-animation");
    requestAnimationFrame(() => {
      if (dom.isConnected && repeatedDanmakuGroups.get(text) === group) {
        dom.classList.add("danmaku-combo-animation");
      }
    });
  });
}

function cleanupExpiredRepeatedDanmaku() {
  const now = Date.now();
  for (const [text, group] of repeatedDanmakuGroups) {
    if (now >= group.expiresAt) {
      repeatedDanmakuGroups.delete(text);
    }
  }
}

function stopRepeatedDanmaku() {
  clearInterval(repeatedDanmakuSetupTimer);
  clearInterval(repeatedDanmakuCleanupTimer);
  repeatedDanmakuSetupTimer = null;
  repeatedDanmakuCleanupTimer = null;
  repeatedDanmakuDomHook?.closeHook();
  repeatedDanmakuDomHook = null;
  repeatedDanmakuGroups.clear();
}

function saveRemoveRepeatedDanmaku() {
  setLocalIsRemoveRepeatedDanmaku(isRemoveRepeatedDanmaku);
}

function getLocalIsRemoveRepeatedDanmaku() {
  return localStorage.getItem("ExSave_isRemoveRepeatedDanmaku") === "1";
}

function setLocalIsRemoveRepeatedDanmaku(value) {
  localStorage.setItem("ExSave_isRemoveRepeatedDanmaku", value ? "1" : "0");
}

function getLocalRepeatedDanmakuSeconds() {
  const saved = localStorage.getItem("ExSave_repeatedDanmakuSeconds");
  if (saved) {
    const value = parseInt(saved, 10);
    if (!isNaN(value) && value >= 1 && value <= repeatedDanmakuMaxSeconds) {
      return value;
    }
  }
  return 5; // 默认5秒
}

function setLocalRepeatedDanmakuSeconds(value) {
  localStorage.setItem("ExSave_repeatedDanmakuSeconds", value.toString());
}

function getLocalIsEnlargeDanmaku() {
  const saved = localStorage.getItem("ExSave_isEnlargeDanmaku");
  if (saved === null) {
    return false; // 默认不开启放大功能
  }
  return saved === "1";
}

function setLocalIsEnlargeDanmaku(value) {
  localStorage.setItem("ExSave_isEnlargeDanmaku", value ? "1" : "0");
}
