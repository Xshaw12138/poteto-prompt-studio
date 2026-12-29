(() => {
  if (window.__POTETO_CONTENT_LOADED__) return;
  window.__POTETO_CONTENT_LOADED__ = true;

  const HOST_ID = 'poteto-ext-root';
  const MIN_COMPOSER_W = 120;
  const MIN_COMPOSER_H = 26;
  const TOAST_MS = 10000;

  let activeEl = null;
  let lastSnapshot = null;
  let toastTimer = null;
  let busy = false;
  let rafId = null;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483640;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .poteto-wrap {
      position: fixed;
      pointer-events: auto;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      display: none;
      align-items: center;
      gap: 6px;
    }
    .poteto-wrap.visible { display: flex; }
    .poteto-pill {
      appearance: none;
      border: 1px solid rgba(179, 69, 25, 0.35);
      background: linear-gradient(135deg, rgba(200, 82, 33, 0.94), rgba(154, 56, 18, 0.94));
      color: #ffffff;
      border-radius: 999px;
      padding: 5px 11px;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.2;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      box-shadow: 0 6px 18px rgba(20, 25, 35, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.25);
      transition: transform 0.14s ease, filter 0.14s ease, opacity 0.14s ease;
      backdrop-filter: blur(8px);
    }
    .poteto-pill:hover { transform: translateY(-1px); filter: brightness(1.06); }
    .poteto-pill:active { transform: translateY(0); }
    .poteto-pill[disabled] { opacity: 0.7; cursor: wait; }
    .poteto-toast {
      position: fixed;
      bottom: 20px;
      right: 20px;
      pointer-events: auto;
      display: none;
      align-items: center;
      gap: 10px;
      background: rgba(20, 25, 35, 0.94);
      color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 12px;
      padding: 9px 13px;
      font-size: 12.5px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.34);
      backdrop-filter: blur(12px);
      max-width: 360px;
    }
    .poteto-toast.visible { display: flex; }
    .poteto-toast.is-err { background: rgba(125, 25, 25, 0.95); }
    .poteto-score {
      font-weight: 700;
      color: #f2a179;
      white-space: nowrap;
    }
    .poteto-undo {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.26);
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
      border-radius: 8px;
      padding: 4px 9px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .poteto-undo:hover { background: rgba(255, 255, 255, 0.22); }
    .poteto-close {
      appearance: none;
      border: none;
      background: transparent;
      color: rgba(248, 250, 252, 0.7);
      font-size: 14px;
      line-height: 1;
      padding: 2px 4px;
      cursor: pointer;
    }
    .poteto-close:hover { color: #ffffff; }
  `;

  const wrap = document.createElement('div');
  wrap.className = 'poteto-wrap';
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'poteto-pill';
  pill.title = 'Poteto Prompt Studio (Alt+Shift+U)';
  pill.textContent = '✦ Poteto';
  wrap.appendChild(pill);

  const toast = document.createElement('div');
  toast.className = 'poteto-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  shadow.appendChild(style);
  shadow.appendChild(wrap);
  shadow.appendChild(toast);

  function ensureMounted() {
    if (!document.documentElement.contains(host)) {
      document.documentElement.appendChild(host);
    }
  }

  function isComposer(el) {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (el === host || host.contains(el)) return false;
    const tag = el.tagName.toLowerCase();
    if (tag === 'textarea') {
      if (el.readOnly || el.disabled) return false;
    } else if (tag === 'input') {
      return false;
    } else if (el.isContentEditable || el.getAttribute('contenteditable') === 'true' || el.getAttribute('role') === 'textbox') {
      if (el.getAttribute('aria-readonly') === 'true') return false;
    } else {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width >= MIN_COMPOSER_W && rect.height >= MIN_COMPOSER_H;
  }

  function readComposerText(el) {
    if (!el) return '';
    if (el.tagName.toLowerCase() === 'textarea') return String(el.value || '');
    return String(el.innerText || el.textContent || '').replace(/\u00a0/g, ' ');
  }

  function writeComposerText(el, text) {
    if (!el) return;
    if (el.tagName.toLowerCase() === 'textarea') {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      if (setter) setter.call(el, text);
      else el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.focus();
      return;
    }

    el.focus();
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);

    let ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch {
      ok = false;
    }
    if (!ok) {
      el.textContent = text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    }
  }

  function positionButton() {
    rafId = null;
    if (!activeEl || !document.contains(activeEl) || !isComposer(activeEl)) {
      wrap.classList.remove('visible');
      return;
    }
    ensureMounted();
    const rect = activeEl.getBoundingClientRect();
    const inViewport = rect.bottom > 10 && rect.top < window.innerHeight - 10 && rect.right > 10 && rect.left < window.innerWidth - 10;
    if (!inViewport) {
      wrap.classList.remove('visible');
      return;
    }
    wrap.classList.add('visible');
    const pillRect = wrap.getBoundingClientRect();
    const btnW = pillRect.width || 86;
    const btnH = pillRect.height || 26;
    let top = rect.top - btnH - 6;
    if (top < 8) top = Math.min(window.innerHeight - btnH - 8, rect.bottom + 6);
    const left = Math.max(8, Math.min(window.innerWidth - btnW - 8, rect.right - btnW));
    wrap.style.top = `${Math.round(top)}px`;
    wrap.style.left = `${Math.round(left)}px`;
  }

  function schedulePosition() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(positionButton);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toast.classList.remove('visible', 'is-err');
    toast.innerHTML = '';
  }

  function showToast(msg, opts = {}) {
    ensureMounted();
    clearTimeout(toastTimer);
    toast.innerHTML = '';
    toast.classList.toggle('is-err', Boolean(opts.isError));

    if (opts.scoreText) {
      const scoreEl = document.createElement('span');
      scoreEl.className = 'poteto-score';
      scoreEl.textContent = opts.scoreText;
      toast.appendChild(scoreEl);
    }

    const msgEl = document.createElement('span');
    msgEl.textContent = msg;
    toast.appendChild(msgEl);

    if (opts.onUndo) {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'poteto-undo';
      undoBtn.textContent = opts.undoLabel || 'Undo';
      undoBtn.addEventListener('click', () => {
        opts.onUndo();
        hideToast();
      });
      toast.appendChild(undoBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'poteto-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', hideToast);
    toast.appendChild(closeBtn);

    toast.classList.add('visible');
    toastTimer = setTimeout(hideToast, opts.duration || TOAST_MS);
  }

  function triggerUpgrade() {
    if (busy || !activeEl) return;
    const rawPrompt = readComposerText(activeEl).trim();
    const isZh = /[\u4e00-\u9fff]/.test(rawPrompt || navigator.language);
    if (!rawPrompt) {
      showToast(isZh ? '输入框为空，先写一句草稿吧' : 'Type a draft prompt first', { duration: 2800 });
      return;
    }

    busy = true;
    pill.disabled = true;
    pill.textContent = '…';
    const target = activeEl;
    const prevText = readComposerText(target);

    chrome.runtime.sendMessage(
      { type: 'POTETO_UPGRADE', payload: { rawPrompt } },
      (res) => {
        busy = false;
        pill.disabled = false;
        pill.textContent = '✦ Poteto';

        if (chrome.runtime.lastError || !res?.ok || !res.result?.upgradedPrompt) {
          const errMsg = chrome.runtime.lastError?.message || res?.error || 'Upgrade failed';
          showToast(errMsg, { isError: true, duration: 4000 });
          return;
        }

        const before = res.result.scores?.before?.total ?? 0;
        const after = res.result.scores?.after?.total ?? 0;
        const upgraded = res.result.upgradedPrompt;
        const viaLabel = res.via === 'bridge' ? (isZh ? '本地服务' : 'Bridge') : (isZh ? '离线' : 'Offline');

        lastSnapshot = { el: target, text: prevText };
        writeComposerText(target, upgraded);
        schedulePosition();

        showToast(isZh ? `已升级（${viaLabel}）` : `Upgraded (${viaLabel})`, {
          scoreText: `${before} → ${after}`,
          undoLabel: isZh ? '撤销' : 'Undo',
          onUndo: () => {
            if (lastSnapshot && document.contains(lastSnapshot.el)) {
              writeComposerText(lastSnapshot.el, lastSnapshot.text);
              schedulePosition();
            }
          },
        });
      }
    );
  }

  pill.addEventListener('mousedown', (e) => {
    // Keep focus on the composer so selection/text replacement stays clean
    e.preventDefault();
  });
  pill.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    triggerUpgrade();
  });

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (isComposer(el)) {
      activeEl = el;
      schedulePosition();
    }
  }, true);

  document.addEventListener('input', (e) => {
    if (isComposer(e.target)) {
      activeEl = e.target;
      schedulePosition();
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && String(e.key || '').toLowerCase() === 'u') {
      if (isComposer(document.activeElement)) {
        e.preventDefault();
        activeEl = document.activeElement;
        triggerUpgrade();
      }
    }
  }, true);

  window.addEventListener('scroll', schedulePosition, true);
  window.addEventListener('resize', schedulePosition, { passive: true });
})();
