/* ==========================================================================
   Opel Corsa D — личный бортжурнал
   Интерактив: меню, скролл-прогресс, появление блоков, счётчики,
   копирование VIN, фильтр журнала, график пробега, лайтбокс галереи.
   ========================================================================== */
(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const NBSP = '\u00A0';
  const DAY = 86400000;

  const formatNumber = (value, decimals = 0) =>
    Number(value).toLocaleString('ru-RU', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  const formatInt = (value) => formatNumber(Math.round(value), 0);
  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));

  /* ------------------------------------------------------------------------
     Шапка, прогресс скролла, подсветка активного раздела
     ------------------------------------------------------------------------ */
  const header = doc.getElementById('site-header');
  const progressBar = doc.getElementById('scroll-progress-bar');
  const navToggle = doc.getElementById('nav-toggle');
  const primaryNav = doc.getElementById('primary-nav');
  const navBackdrop = doc.getElementById('nav-backdrop');
  const navLinks = Array.from(doc.querySelectorAll('.nav .nav-link'));
  const headerCta = doc.querySelector('.header-cta');
  const spySections = ['about', 'service', 'journal', 'mileage', 'gallery', 'docs']
    .map((id) => doc.getElementById(id))
    .filter(Boolean);

  let scrollTicking = false;

  function updateActiveNav() {
    const marker = window.scrollY + window.innerHeight * 0.38;
    let currentId = '';
    spySections.forEach((section) => {
      const top = section.getBoundingClientRect().top + window.scrollY;
      if (top <= marker) currentId = section.id;
    });
    navLinks.forEach((link) => {
      link.classList.toggle('is-active', link.getAttribute('href') === '#' + currentId);
    });
    if (headerCta) headerCta.classList.toggle('is-active', currentId === 'docs');
  }

  function onScroll() {
    scrollTicking = false;
    const y = window.scrollY || window.pageYOffset || 0;
    if (header) header.classList.toggle('is-scrolled', y > 24);
    const scrollHeight = root.scrollHeight - window.innerHeight;
    const progress = scrollHeight > 0 ? Math.min(1, Math.max(0, y / scrollHeight)) : 0;
    if (progressBar) progressBar.style.width = (progress * 100).toFixed(2) + '%';
    updateActiveNav();
  }

  window.addEventListener('scroll', () => {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(onScroll);
    }
  }, { passive: true });
  onScroll();

  /* ------------------------------------------------------------------------
     Мобильное меню
     ------------------------------------------------------------------------ */
  function setMenu(open) {
    if (!header || !navToggle) return;
    header.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    if (navBackdrop) navBackdrop.hidden = !open;
    doc.body.classList.toggle('is-locked', open);
  }

  if (header && navToggle && primaryNav && navBackdrop) {
    navToggle.addEventListener('click', () => {
      setMenu(!header.classList.contains('nav-open'));
    });
    navBackdrop.addEventListener('click', () => {
      setMenu(false);
      navToggle.focus();
    });
    primaryNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        if (header.classList.contains('nav-open')) setMenu(false);
      });
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 980 && header.classList.contains('nav-open')) setMenu(false);
    });
  }

  /* ------------------------------------------------------------------------
     Появление блоков при скролле
     ------------------------------------------------------------------------ */
  const revealEls = Array.from(doc.querySelectorAll('.reveal'));
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* ------------------------------------------------------------------------
     Анимация чисел (пробег, мощность, расходы)
     ------------------------------------------------------------------------ */
  const counters = Array.from(doc.querySelectorAll('[data-count]'));

  function setCounterFinal(el) {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    if (Number.isFinite(target)) el.textContent = formatNumber(target, decimals);
  }

  function animateCounter(el) {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    if (!Number.isFinite(target)) return;
    if (reduceMotion) {
      el.textContent = formatNumber(target, decimals);
      return;
    }
    const duration = 1500;
    const startTime = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = formatNumber(target * eased, decimals);
      if (progress < 1) {
        window.requestAnimationFrame(step);
      } else {
        el.textContent = formatNumber(target, decimals);
      }
    };
    el.textContent = formatNumber(0, decimals);
    window.requestAnimationFrame(step);
  }

  if (reduceMotion || !('IntersectionObserver' in window) || !counters.length) {
    counters.forEach(setCounterFinal);
  } else {
    const counterObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.55 });
    counters.forEach((el) => counterObserver.observe(el));
  }

  /* ------------------------------------------------------------------------
     Тост и копирование VIN
     ------------------------------------------------------------------------ */
  const toast = doc.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2500);
  }

  const copyBtn = doc.getElementById('copy-vin');
  const vinValueEl = doc.getElementById('vin-value');

  if (copyBtn && vinValueEl) {
    const setCopyIcon = (iconId) => {
      copyBtn.innerHTML = '<svg class="icon icon--sm" aria-hidden="true"><use href="#' + iconId + '"></use></svg>';
    };
    let copyResetTimer = null;

    copyBtn.addEventListener('click', async () => {
      const vin = vinValueEl.textContent.trim();
      let copied = false;

      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(vin);
          copied = true;
        } catch (error) {
          copied = false;
        }
      }

      if (!copied) {
        const helper = doc.createElement('textarea');
        helper.value = vin;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.top = '-1000px';
        helper.style.opacity = '0';
        doc.body.appendChild(helper);
        helper.select();
        try {
          copied = doc.execCommand('copy');
        } catch (error) {
          copied = false;
        }
        doc.body.removeChild(helper);
      }

      if (copied) {
        copyBtn.classList.add('is-copied');
        setCopyIcon('i-check');
        showToast('VIN скопирован: ' + vin);
        window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(() => {
          copyBtn.classList.remove('is-copied');
          setCopyIcon('i-copy');
        }, 2200);
      } else {
        showToast('Не удалось скопировать. VIN: ' + vin);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Фильтр журнала обслуживания
     ------------------------------------------------------------------------ */
  const filterButtons = Array.from(doc.querySelectorAll('.filter'));
  const journalRows = Array.from(doc.querySelectorAll('.journal-row'));

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter || 'all';
      filterButtons.forEach((item) => {
        const active = item === button;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      journalRows.forEach((row) => {
        const matches = filter === 'all' || row.dataset.status === filter;
        row.hidden = !matches;
      });
    });
  });

  /* ------------------------------------------------------------------------
     График пробега
     ------------------------------------------------------------------------ */
  const chartWrap = doc.getElementById('mileage-chart-wrap');
  const chartSvg = doc.getElementById('mileage-chart');
  const chartTooltip = doc.getElementById('chart-tooltip');

  if (chartWrap && chartSvg && chartTooltip) {
    const mileageData = [
      { date: '2025-11-05', km: 161520, note: '' },
      { date: '2026-01-17', km: 162608, note: 'Обновил масло' },
      { date: '2026-03-29', km: 163493, note: 'Залил масло (т.к. закончилось)' },
      { date: '2026-05-04', km: 164050, note: 'Ремонт авто' },
      { date: '2026-06-02', km: 164185, note: '' },
      { date: '2026-06-12', km: 164198, note: '' },
      { date: '2026-09-02', km: 166107, note: '' },
      { date: '2026-09-08', km: 166107, note: '' },
      { date: '2026-11-01', km: 167012, note: '' },
      { date: '2026-11-17', km: 167371, note: 'Текущий пробег' }
    ];

    const parseIsoDate = (iso) => {
      const parts = iso.split('-').map(Number);
      return new Date(parts[0], parts[1] - 1, parts[2]);
    };
    const records = mileageData
      .map((item) => ({ ...item, dateObj: parseIsoDate(item.date) }))
      .sort((a, b) => a.dateObj - b.dateObj);

    const monthsShort = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    const monthsGenitive = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const formatLongDate = (dateObj) =>
      dateObj.getDate() + ' ' + monthsGenitive[dateObj.getMonth()] + ' ' + dateObj.getFullYear();

    // Средний темп по фактическим датам
    const firstRecord = records[0];
    const lastRecord = records[records.length - 1];
    const totalDays = (lastRecord.dateObj.getTime() - firstRecord.dateObj.getTime()) / DAY;
    if (totalDays > 0) {
      const averagePerMonth = Math.round(((lastRecord.km - firstRecord.km) / totalDays) * 30.4375);
      const avgEl = doc.getElementById('avg-per-month');
      if (avgEl) avgEl.textContent = '≈ ' + formatInt(averagePerMonth) + NBSP + 'км';
    }

    function buildSmoothPath(points) {
      if (!points.length) return '';
      if (points.length === 1) {
        return 'M ' + points[0].x.toFixed(2) + ' ' + points[0].y.toFixed(2);
      }
      let d = 'M ' + points[0].x.toFixed(2) + ' ' + points[0].y.toFixed(2);
      for (let i = 0; i < points.length - 1; i += 1) {
        const p0 = points[i - 1] || points[i];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2] || p2;
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = p2.y - (p3.y - p1.y) / 6;
        d += ' C ' + c1x.toFixed(2) + ' ' + c1y.toFixed(2) + ', ' +
          c2x.toFixed(2) + ' ' + c2y.toFixed(2) + ', ' +
          p2.x.toFixed(2) + ' ' + p2.y.toFixed(2);
      }
      return d;
    }

    let chartState = null;
    let activeIndex = null;
    let resizeFrame = null;

    function hideTooltip() {
      activeIndex = null;
      chartTooltip.classList.remove('is-visible');
      if (chartState) {
        chartState.pointsEls.forEach((el) => el.classList.remove('is-active'));
        if (chartState.cursor) chartState.cursor.style.opacity = '0';
      }
    }

    function showPoint(index) {
      if (!chartState) return;
      const point = chartState.points[index];
      if (!point) return;
      activeIndex = index;

      chartState.pointsEls.forEach((el, i) => el.classList.toggle('is-active', i === index));
      if (chartState.cursor) {
        chartState.cursor.setAttribute('x1', point.x.toFixed(2));
        chartState.cursor.setAttribute('x2', point.x.toFixed(2));
        chartState.cursor.style.opacity = '1';
      }

      let html = '<span class="tt-date">' + formatLongDate(point.dateObj) + '</span>' +
        '<span class="tt-km">' + formatInt(point.km) + NBSP + 'км</span>';
      if (point.note) html += '<span class="tt-note">' + escapeHtml(point.note) + '</span>';
      chartTooltip.innerHTML = html;

      const placeBelow = point.y < 104;
      chartTooltip.classList.toggle('is-below', placeBelow);

      const halfWidth = (chartTooltip.offsetWidth || 150) / 2 + 4;
      const left = Math.min(Math.max(point.x, halfWidth), chartState.width - halfWidth);
      chartTooltip.style.left = left.toFixed(1) + 'px';
      chartTooltip.style.top = point.y.toFixed(1) + 'px';
      chartTooltip.classList.add('is-visible');
    }

    function renderChart() {
      const width = Math.round(chartWrap.clientWidth);
      const height = Math.round(chartWrap.clientHeight);
      if (width < 10 || height < 10) return;

      hideTooltip();

      const compact = width < 520;
      const pad = { top: 26, right: compact ? 16 : 24, bottom: 36, left: compact ? 58 : 64 };
      const innerWidth = width - pad.left - pad.right;
      const innerHeight = height - pad.top - pad.bottom;
      const baseY = pad.top + innerHeight;

      const first = records[0];
      const last = records[records.length - 1];
      const tMin = first.dateObj.getTime() - 4 * DAY;
      const tMax = last.dateObj.getTime() + 5 * DAY;
      const yMin = 160000;
      const yMax = 168000;

      const xScale = (time) => pad.left + ((time - tMin) / (tMax - tMin)) * innerWidth;
      const yScale = (km) => pad.top + (1 - (km - yMin) / (yMax - yMin)) * innerHeight;

      const points = records.map((record) => ({
        ...record,
        x: xScale(record.dateObj.getTime()),
        y: yScale(record.km)
      }));

      let gridMarkup = '';
      [160000, 162000, 164000, 166000, 168000].forEach((value) => {
        const gy = yScale(value);
        gridMarkup += '<line class="chart-grid-line" x1="' + pad.left + '" x2="' + (width - pad.right) +
          '" y1="' + gy.toFixed(2) + '" y2="' + gy.toFixed(2) + '"/>';
        gridMarkup += '<text class="chart-axis-label" x="' + (pad.left - 8) + '" y="' + (gy + 3.5).toFixed(2) +
          '" text-anchor="end">' + formatInt(value) + '</text>';
      });

      let ticksMarkup = '';
      const monthStep = compact ? 3 : 2;
      for (let offset = 0; offset <= 12; offset += monthStep) {
        const tickDate = new Date(2025, 10 + offset, 1);
        const time = tickDate.getTime();
        if (time > tMax || time < tMin) continue;
        const tx = xScale(time);
        const label = tickDate.getMonth() === 10
          ? monthsShort[tickDate.getMonth()] + ' ’' + String(tickDate.getFullYear()).slice(-2)
          : monthsShort[tickDate.getMonth()];
        ticksMarkup += '<line class="chart-axis-tick" x1="' + tx.toFixed(2) + '" x2="' + tx.toFixed(2) +
          '" y1="' + baseY + '" y2="' + (baseY + 5) + '"/>';
        ticksMarkup += '<text class="chart-axis-label" x="' + tx.toFixed(2) + '" y="' + (height - 10) +
          '" text-anchor="middle">' + label + '</text>';
      }

      const linePath = buildSmoothPath(points);
      const areaPath = linePath +
        ' L ' + points[points.length - 1].x.toFixed(2) + ' ' + baseY +
        ' L ' + points[0].x.toFixed(2) + ' ' + baseY + ' Z';

      let pointsMarkup = '';
      points.forEach((point, index) => {
        const label = formatLongDate(point.dateObj) + ': ' + formatInt(point.km) + ' км' +
          (point.note ? '. ' + point.note : '');
        pointsMarkup += '<g class="chart-point-group">' +
          '<circle class="chart-hit" cx="' + point.x.toFixed(2) + '" cy="' + point.y.toFixed(2) + '" r="20"/>' +
          '<circle class="chart-point" data-index="' + index + '" cx="' + point.x.toFixed(2) + '" cy="' + point.y.toFixed(2) +
          '" r="5" tabindex="0" role="img" aria-label="' + escapeHtml(label) + '"/>' +
          '</g>';
      });

      chartSvg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      chartSvg.setAttribute('width', String(width));
      chartSvg.setAttribute('height', String(height));
      chartSvg.innerHTML =
        '<defs><linearGradient id="chartAreaGradient" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#e58a33" stop-opacity=".32"/>' +
        '<stop offset="72%" stop-color="#e58a33" stop-opacity=".06"/>' +
        '<stop offset="100%" stop-color="#e58a33" stop-opacity="0"/>' +
        '</linearGradient></defs>' +
        gridMarkup + ticksMarkup +
        '<path class="chart-area" fill="url(#chartAreaGradient)" d="' + areaPath + '"/>' +
        '<path class="chart-line" d="' + linePath + '"/>' +
        '<line class="chart-cursor" x1="0" x2="0" y1="' + pad.top + '" y2="' + baseY + '"/>' +
        pointsMarkup;

      const cursor = chartSvg.querySelector('.chart-cursor');
      const pointsEls = Array.from(chartSvg.querySelectorAll('.chart-point'));
      chartState = { width, height, points, cursor, pointsEls };

      pointsEls.forEach((el, index) => {
        el.addEventListener('pointerenter', () => showPoint(index));
        el.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          el.focus({ preventScroll: true });
          showPoint(index);
        });
        el.addEventListener('focus', () => showPoint(index));
        el.addEventListener('blur', () => {
          if (activeIndex === index) hideTooltip();
        });
        el.addEventListener('pointerleave', (event) => {
          if (event.pointerType === 'mouse' || !event.pointerType) {
            if (doc.activeElement === el) el.blur();
            hideTooltip();
          }
        });
      });
    }

    chartSvg.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch') hideTooltip();
    });
    chartSvg.addEventListener('pointercancel', hideTooltip);
    doc.addEventListener('pointerdown', (event) => {
      if (activeIndex !== null && !chartWrap.contains(event.target)) hideTooltip();
    });

    renderChart();
    window.requestAnimationFrame(renderChart);

    if ('ResizeObserver' in window) {
      const chartResizeObserver = new ResizeObserver(() => {
        window.cancelAnimationFrame(resizeFrame);
        resizeFrame = window.requestAnimationFrame(renderChart);
      });
      chartResizeObserver.observe(chartWrap);
    } else {
      window.addEventListener('resize', () => {
        window.cancelAnimationFrame(resizeFrame);
        resizeFrame = window.requestAnimationFrame(renderChart);
      });
    }
  }

  /* ------------------------------------------------------------------------
     Лайтбокс галереи
     ------------------------------------------------------------------------ */
  const lightbox = doc.getElementById('lightbox');
  const lightboxImg = doc.getElementById('lightbox-img');
  const lightboxTitle = doc.getElementById('lightbox-title');
  const lightboxCaption = doc.getElementById('lightbox-caption');
  const lightboxCurrent = doc.getElementById('lightbox-current');
  const lightboxTotal = doc.getElementById('lightbox-total');
  const lightboxClose = doc.getElementById('lightbox-close');
  const lightboxPrev = doc.getElementById('lightbox-prev');
  const lightboxNext = doc.getElementById('lightbox-next');
  const galleryTriggers = Array.from(doc.querySelectorAll('[data-lightbox]'));

  if (lightbox && lightboxImg && galleryTriggers.length) {
    const galleryItems = galleryTriggers.map((trigger) => {
      const image = trigger.querySelector('img');
      return {
        src: trigger.dataset.src || (image ? image.getAttribute('src') : ''),
        title: trigger.dataset.title || '',
        caption: trigger.dataset.caption || '',
        alt: image ? image.alt : (trigger.dataset.title || '')
      };
    });

    let currentIndex = 0;
    let lastFocused = null;
    let closeTimer = null;

    function renderLightbox(index) {
      currentIndex = (index + galleryItems.length) % galleryItems.length;
      const item = galleryItems[currentIndex];
      lightboxImg.src = item.src;
      lightboxImg.alt = item.alt;
      if (lightboxTitle) lightboxTitle.textContent = item.title;
      if (lightboxCaption) lightboxCaption.textContent = item.caption;
      if (lightboxCurrent) lightboxCurrent.textContent = String(currentIndex + 1);
      if (lightboxTotal) lightboxTotal.textContent = String(galleryItems.length);
    }

    function openLightbox(index) {
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      if (header && header.classList.contains('nav-open')) setMenu(false);
      lastFocused = doc.activeElement;
      renderLightbox(index);
      lightbox.hidden = false;
      // Форсируем перерасчёт стилей, чтобы сработала transition-анимация
      void lightbox.offsetWidth;
      lightbox.classList.add('is-open');
      doc.body.classList.add('is-locked');
      if (lightboxClose) lightboxClose.focus({ preventScroll: true });
    }

    function closeLightbox() {
      if (lightbox.hidden) return;
      lightbox.classList.remove('is-open');
      doc.body.classList.remove('is-locked');
      const finish = () => {
        lightbox.hidden = true;
        lightboxImg.removeAttribute('src');
        if (lastFocused && typeof lastFocused.focus === 'function') {
          lastFocused.focus({ preventScroll: true });
        }
      };
      if (reduceMotion) {
        finish();
      } else {
        closeTimer = window.setTimeout(() => {
          closeTimer = null;
          finish();
        }, 240);
      }
    }

    galleryTriggers.forEach((trigger, index) => {
      trigger.addEventListener('click', () => openLightbox(index));
    });
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightboxPrev) lightboxPrev.addEventListener('click', () => renderLightbox(currentIndex - 1));
    if (lightboxNext) lightboxNext.addEventListener('click', () => renderLightbox(currentIndex + 1));

    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) closeLightbox();
    });

    doc.addEventListener('keydown', (event) => {
      if (lightbox.hidden) {
        if (event.key === 'Escape' && header && header.classList.contains('nav-open')) {
          setMenu(false);
          if (navToggle) navToggle.focus();
        }
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        renderLightbox(currentIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        renderLightbox(currentIndex + 1);
      } else if (event.key === 'Tab') {
        const focusable = [lightboxClose, lightboxPrev, lightboxNext].filter(Boolean);
        if (!focusable.length) return;
        const currentPosition = focusable.indexOf(doc.activeElement);
        event.preventDefault();
        const nextPosition = event.shiftKey
          ? (currentPosition - 1 + focusable.length) % focusable.length
          : (currentPosition + 1) % focusable.length;
        focusable[nextPosition].focus();
      }
    });
  }
})();
