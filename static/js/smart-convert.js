/**
 * FileForge — Smart Convert Module
 * Drag-and-drop file conversion with intelligent format detection.
 */

(function () {
    'use strict';

    // ─── Format Mapping ────────────────────────────────────────
    // Maps source extension → { category, targets[] }
    const FORMAT_MAP = {
        // Images
        'jpg':  { category: 'Image',    targets: ['png', 'webp', 'avif', 'pdf', 'ico'] },
        'jpeg': { category: 'Image',    targets: ['png', 'webp', 'avif', 'pdf', 'ico'] },
        'png':  { category: 'Image',    targets: ['jpg', 'webp', 'avif', 'pdf', 'ico'] },
        'webp': { category: 'Image',    targets: ['jpg', 'png', 'avif'] },
        'avif': { category: 'Image',    targets: ['jpg', 'png', 'webp'] },
        'heic': { category: 'Image',    targets: ['jpg', 'png', 'webp', 'avif'] },
        'heif': { category: 'Image',    targets: ['jpg', 'png', 'webp', 'avif'] },
        'svg':  { category: 'Image',    targets: ['jpg', 'png'] },
        'bmp':  { category: 'Image',    targets: ['jpg', 'png', 'webp', 'avif'] },
        // Video
        'mp4':  { category: 'Video',    targets: ['mp3', 'm4a', 'gif', 'ogg'] },
        'mov':  { category: 'Video',    targets: ['mp4', 'mp3', 'm4a', 'gif'] },
        'webm': { category: 'Video',    targets: ['mp4', 'mp3'] },
        'mkv':  { category: 'Video',    targets: ['mp4'] },
        'avi':  { category: 'Video',    targets: ['mp4'] },
        // Audio
        'wav':  { category: 'Audio',    targets: ['mp3', 'ogg', 'flac'] },
        'mp3':  { category: 'Audio',    targets: ['ogg', 'flac'] },
        'm4a':  { category: 'Audio',    targets: ['mp3', 'ogg', 'flac'] },
        'flac': { category: 'Audio',    targets: ['mp3', 'ogg'] },
        'ogg':  { category: 'Audio',    targets: ['mp3', 'flac'] },
        'aac':  { category: 'Audio',    targets: ['mp3', 'ogg', 'flac'] },
        // Documents
        'pdf':  { category: 'Document', targets: ['jpg', 'png', 'docx'] },
        'doc':  { category: 'Document', targets: ['pdf'] },
        'docx': { category: 'Document', targets: ['pdf'] },
        'xls':  { category: 'Document', targets: ['pdf'] },
        'xlsx': { category: 'Document', targets: ['pdf'] },
    };

    // Target format display info
    const FORMAT_INFO = {
        'jpg':  { label: 'JPG',  icon: '🖼️', group: 'Image' },
        'png':  { label: 'PNG',  icon: '🖼️', group: 'Image' },
        'webp': { label: 'WEBP', icon: '🌐', group: 'Image' },
        'avif': { label: 'AVIF', icon: '🎨', group: 'Image' },
        'ico':  { label: 'ICO',  icon: '🔷', group: 'Image' },
        'pdf':  { label: 'PDF',  icon: '📄', group: 'Document' },
        'docx': { label: 'DOCX', icon: '📝', group: 'Document' },
        'mp4':  { label: 'MP4',  icon: '🎬', group: 'Video' },
        'gif':  { label: 'GIF',  icon: '🎞️', group: 'Image' },
        'mp3':  { label: 'MP3',  icon: '🎵', group: 'Audio' },
        'm4a':  { label: 'M4A',  icon: '🎵', group: 'Audio' },
        'ogg':  { label: 'OGG',  icon: '🎵', group: 'Audio' },
        'flac': { label: 'FLAC', icon: '🎵', group: 'Audio' },
    };

    // Source extension → icon
    function getFileIcon(ext) {
        const map = FORMAT_MAP[ext];
        if (!map) return '📎';
        switch (map.category) {
            case 'Image':    return '🖼️';
            case 'Video':    return '🎬';
            case 'Audio':    return '🎵';
            case 'Document': return '📄';
            default:         return '📎';
        }
    }

    function getFileCategory(ext) {
        return FORMAT_MAP[ext]?.category || 'Unknown';
    }

    function formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function getExtension(filename) {
        return (filename.split('.').pop() || '').toLowerCase();
    }

    function normalizeExt(ext) {
        if (ext === 'jpeg') return 'jpg';
        if (ext === 'heif') return 'heic';
        return ext;
    }

    function allFilesSameFormat() {
        if (files.length <= 1) return false;
        const firstExt = normalizeExt(files[0].ext);
        return files.every(f => normalizeExt(f.ext) === firstExt);
    }

    // ─── State ─────────────────────────────────────────────────
    let files = []; // Array of { id, file, ext, selectedTarget, status }
    let fileIdCounter = 0;
    let openDropdownId = null;
    const fetchState = {
        url: '',
        format: 'mp4',
        quality: '',
        info: null,
        loadingInfo: false,
        downloading: false,
        statusMsg: '',
        statusType: '',
    };

    // ─── Render ────────────────────────────────────────────────
    function render() {
        const box = document.getElementById('smart-convert-box');
        if (!box) return;

        if (window.currentMode === 'fetch') {
            renderFetch(box);
            return;
        }

        if (files.length === 0) {
            renderEmpty(box);
        } else {
            renderFileList(box);
        }
    }

    function renderFetch(box) {
        const hasUrl = fetchState.url.trim().length > 0;
        const isBusy = fetchState.loadingInfo || fetchState.downloading;

        let infoHtml = '';
        if (fetchState.info) {
            const info = fetchState.info;
            infoHtml = `
                <div class="sc-fetch-info">
                    ${info.thumbnail ? `<img src="${escapeHtml(info.thumbnail)}" alt="Thumbnail" class="sc-fetch-thumb">` : ''}
                    <div class="sc-fetch-info-text">
                        <div class="sc-fetch-info-title">${escapeHtml(info.title || 'Media')}</div>
                        <div class="sc-fetch-info-meta">${escapeHtml(info.uploader || '')}${info.duration_string ? ' · ' + escapeHtml(info.duration_string) : ''}</div>
                    </div>
                </div>
            `;
        }

        const FETCH_FORMATS = [
            { value: 'mp4', icon: '🎬', label: 'MP4', sub: 'Video' },
            { value: 'mp3', icon: '🎵', label: 'MP3', sub: 'Audio' },
        ];
        const activeFmt = FETCH_FORMATS.find(f => f.value === fetchState.format) || FETCH_FORMATS[0];

        let qualityHtml = '';
        if (fetchState.format === 'mp4' && fetchState.info?.formats?.length) {
            const qLabel = fetchState.quality || 'Best Quality';
            qualityHtml = `
                <button type="button" id="sc-fetch-quality-btn" class="sc-modern-select-btn sc-quality-btn" ${isBusy ? 'disabled' : ''} title="Video Quality">
                    <span class="sc-modern-select-icon">⚡</span>
                    <span class="sc-modern-select-text">
                        <span class="sc-modern-select-label">${escapeHtml(qLabel)}</span>
                    </span>
                    <svg class="sc-modern-select-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
            `;
        }

        let statusHtml = '';
        if (fetchState.downloading) {
            statusHtml = `
                <div class="sc-fetch-status info">
                    <div class="sc-spinner"></div>
                    <span>Downloading ${fetchState.format.toUpperCase()}...</span>
                </div>
            `;
        } else if (fetchState.statusMsg) {
            statusHtml = `<div class="sc-fetch-status ${fetchState.statusType}">${escapeHtml(fetchState.statusMsg)}</div>`;
        }

        box.innerHTML = `
            <div class="sc-fetch">
                <div class="sc-upload-icon">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                        <polyline points="7 10 12 15 17 10"/>
                        <line x1="12" y1="15" x2="12" y2="3"/>
                    </svg>
                </div>
                <h3 class="sc-title">Paste a URL to fetch</h3>
                <p class="sc-subtitle">YouTube, TikTok, and more — choose a format and download.</p>

                <div class="sc-fetch-row">
                    <input type="url" id="sc-fetch-url" class="sc-fetch-input" placeholder="https://youtube.com/watch?v=... or TikTok URL" ${isBusy ? 'disabled' : ''}>
                    <button type="button" id="sc-fetch-format-btn" class="sc-modern-select-btn" ${isBusy ? 'disabled' : ''} title="Output Format">
                        <span class="sc-modern-select-icon">${activeFmt.icon}</span>
                        <span class="sc-modern-select-text">
                            <span class="sc-modern-select-label">${activeFmt.label}</span>
                            <span class="sc-modern-select-sub">${activeFmt.sub}</span>
                        </span>
                        <svg class="sc-modern-select-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                    </button>
                    ${qualityHtml}
                </div>

                ${infoHtml}

                <div class="sc-fetch-actions">
                    <button type="button" id="sc-fetch-info-btn" class="sc-add-more-btn" ${!hasUrl || isBusy ? 'disabled' : ''}>
                        ${fetchState.loadingInfo ? 'Loading Info...' : '🔍 Fetch Info'}
                    </button>
                    <button type="button" id="sc-fetch-download-btn" class="sc-select-btn" ${!hasUrl || isBusy ? 'disabled' : ''}>
                        ⬇️ Download ${fetchState.format.toUpperCase()}
                    </button>
                </div>

                ${statusHtml}
            </div>
        `;

        const urlInput = box.querySelector('#sc-fetch-url');
        const formatBtn = box.querySelector('#sc-fetch-format-btn');
        const qualityBtn = box.querySelector('#sc-fetch-quality-btn');
        const infoBtn = box.querySelector('#sc-fetch-info-btn');
        const downloadBtn = box.querySelector('#sc-fetch-download-btn');

        urlInput.value = fetchState.url;

        urlInput.addEventListener('input', (e) => {
            const newUrl = e.target.value;
            if (newUrl.trim() !== fetchState.url.trim()) {
                fetchState.info = null;
                fetchState.quality = '';
                fetchState.statusMsg = '';
            }
            fetchState.url = newUrl;
            const enabled = newUrl.trim().length > 0 && !fetchState.loadingInfo && !fetchState.downloading;
            infoBtn.disabled = !enabled;
            downloadBtn.disabled = !enabled;
        });

        urlInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && fetchState.url.trim() && !isBusy) {
                e.preventDefault();
                downloadFetchedMedia();
            }
        });

        formatBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openFetchMenu(formatBtn, FETCH_FORMATS.map(f => ({
                value: f.value,
                icon: f.icon,
                label: f.label,
                sub: f.value === 'mp4' ? 'Video with audio' : 'Audio only',
                selected: fetchState.format === f.value,
            })), (val) => {
                fetchState.format = val;
                if (fetchState.format !== 'mp4') fetchState.quality = '';
                render();
            });
        });

        if (qualityBtn) {
            qualityBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const items = [
                    { value: '', icon: '✨', label: 'Best Quality', sub: 'Highest available', selected: !fetchState.quality },
                    ...fetchState.info.formats.map(f => ({
                        value: f.quality,
                        icon: '📺',
                        label: f.quality,
                        sub: (f.ext || 'mp4').toUpperCase(),
                        selected: fetchState.quality === f.quality,
                    })),
                ];
                openFetchMenu(qualityBtn, items, (val) => {
                    fetchState.quality = val;
                    render();
                });
            });
        }

        infoBtn.addEventListener('click', fetchUrlInfo);
        downloadBtn.addEventListener('click', downloadFetchedMedia);
    }

    function openFetchMenu(anchorBtn, items, onSelect) {
        const wasOpenForSame = document.getElementById('sc-dropdown-wrapper')?.dataset.anchorId === anchorBtn.id;
        closeDropdown();
        if (wasOpenForSame) return;

        anchorBtn.classList.add('open');

        const menuItemsHtml = items.map(it => `
            <button type="button" class="sc-modern-menu-item ${it.selected ? 'selected' : ''}" data-value="${escapeHtml(it.value)}">
                <span class="sc-modern-menu-icon">${it.icon}</span>
                <span class="sc-modern-menu-info">
                    <span class="sc-modern-menu-label">${escapeHtml(it.label)}</span>
                    ${it.sub ? `<span class="sc-modern-menu-sub">${escapeHtml(it.sub)}</span>` : ''}
                </span>
                ${it.selected ? '<span class="sc-modern-menu-check">✓</span>' : ''}
            </button>
        `).join('');

        const rect = anchorBtn.getBoundingClientRect();
        const wrapper = document.createElement('div');
        wrapper.id = 'sc-dropdown-wrapper';
        wrapper.dataset.anchorId = anchorBtn.id;
        wrapper.className = 'sc-dropdown-wrapper';
        wrapper.innerHTML = `<div class="sc-modern-menu">${menuItemsHtml}</div>`;
        wrapper.style.position = 'fixed';
        wrapper.style.top = (rect.bottom + 6) + 'px';
        wrapper.style.left = rect.left + 'px';
        wrapper.style.minWidth = Math.max(rect.width, 190) + 'px';
        wrapper.style.zIndex = '9999';

        document.body.appendChild(wrapper);

        requestAnimationFrame(() => {
            const menuRect = wrapper.getBoundingClientRect();
            if (menuRect.right > window.innerWidth - 12) {
                wrapper.style.left = Math.max(12, window.innerWidth - menuRect.width - 12) + 'px';
            }
            if (menuRect.bottom > window.innerHeight - 12) {
                wrapper.style.top = Math.max(12, rect.top - menuRect.height - 6) + 'px';
            }
        });

        wrapper.querySelectorAll('.sc-modern-menu-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const val = btn.dataset.value;
                closeDropdown();
                onSelect(val);
            });
        });

        setTimeout(() => {
            document.addEventListener('click', handleOutsideClick);
        }, 10);
    }

    async function fetchUrlInfo() {
        const url = fetchState.url.trim();
        if (!url) {
            showToast('Please paste a URL first', 'warning');
            return;
        }
        fetchState.loadingInfo = true;
        fetchState.statusMsg = '';
        render();

        try {
            const formData = new FormData();
            formData.append('url', url);
            const resp = await fetch('/api/media/info', { method: 'POST', body: formData });
            const result = await resp.json();
            if (result.success) {
                fetchState.info = result.data;
                fetchState.quality = '';
            } else {
                fetchState.statusMsg = result.error || 'Failed to fetch media info';
                fetchState.statusType = 'error';
                showToast(fetchState.statusMsg, 'error');
            }
        } catch (err) {
            fetchState.statusMsg = 'Failed to fetch media info';
            fetchState.statusType = 'error';
            showToast(fetchState.statusMsg, 'error');
        } finally {
            fetchState.loadingInfo = false;
            render();
        }
    }

    async function downloadFetchedMedia() {
        const url = fetchState.url.trim();
        if (!url) {
            showToast('Please paste a URL first', 'warning');
            return;
        }
        fetchState.downloading = true;
        fetchState.statusMsg = '';
        render();

        try {
            const formData = new FormData();
            formData.append('url', url);
            formData.append('format_type', fetchState.format);
            if (fetchState.format === 'mp4' && fetchState.quality) {
                formData.append('quality', fetchState.quality);
            }

            const resp = await fetch('/api/media/download', { method: 'POST', body: formData });
            const contentType = resp.headers.get('content-type') || '';
            if (!resp.ok || contentType.includes('application/json')) {
                const errData = await resp.json().catch(() => ({}));
                throw new Error(errData.error || errData.detail || `Download failed (${resp.status})`);
            }

            const blob = await resp.blob();
            let filename = `download.${fetchState.format}`;
            const cd = resp.headers.get('Content-Disposition');
            if (cd) {
                const utf8Match = cd.match(/filename\*=UTF-8''([^;]+)/i);
                const basicMatch = cd.match(/filename="?([^";]+)"?/i);
                if (utf8Match) filename = decodeURIComponent(utf8Match[1]);
                else if (basicMatch) filename = basicMatch[1];
            }

            downloadBlob(blob, filename);
            fetchState.statusMsg = `Downloaded: ${filename}`;
            fetchState.statusType = 'success';
            showToast(`Downloaded ${filename}`, 'success');
        } catch (err) {
            console.error('Fetch download error:', err);
            fetchState.statusMsg = err.message || 'Download failed';
            fetchState.statusType = 'error';
            showToast(fetchState.statusMsg, 'error');
        } finally {
            fetchState.downloading = false;
            render();
        }
    }

    function renderEmpty(box) {
        let actionWord = 'convert';
        if (window.currentMode === 'compress') actionWord = 'compress';
        if (window.currentMode === 'ai') actionWord = 'summarize';

        box.innerHTML = `
            <div class="sc-empty">
                <div class="sc-upload-icon">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                        <polyline points="17 8 12 3 7 8"/>
                        <line x1="12" y1="3" x2="12" y2="15"/>
                    </svg>
                </div>
                <h3 class="sc-title">Select your file to ${actionWord}</h3>
                <p class="sc-subtitle">or drop your file here.</p>
                <button class="sc-select-btn" id="sc-select-btn">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                    </svg>
                    Select File
                </button>
            </div>
        `;
        box.querySelector('#sc-select-btn').addEventListener('click', openFilePicker);
    }

    function renderFileList(box) {
        const itemsHtml = files.map(f => {
            const extUpper = f.ext.toUpperCase();
            const catColor = getCategoryColor(f.ext);
            const targetInfo = f.selectedTarget ? FORMAT_INFO[f.selectedTarget] : null;
            const targetLabel = targetInfo ? targetInfo.label : 'Select Format';
            const targetBtnClass = f.selectedTarget ? 'sc-format-selected' : '';

            let statusHtml = '';
            let actionLabel = 'Convert';
            if (window.currentMode === 'compress') actionLabel = 'Compress';
            if (window.currentMode === 'ai') actionLabel = 'Summarize';

            if (f.status === 'converting') {
                statusHtml = '<div class="sc-spinner"></div>';
            } else if (f.status === 'done') {
                statusHtml = '<span class="sc-done">✅</span>';
            } else if (f.status === 'error') {
                statusHtml = '<span class="sc-error-badge">❌</span>';
            } else {
                statusHtml = `<button class="sc-convert-btn" data-id="${f.id}" title="${actionLabel} this file">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
                    </svg>
                    ${actionLabel}
                </button>`;
            }

            let formatUI = '';
            if (window.currentMode === 'compress') {
                formatUI = `<div class="sc-quality-wrap" style="display:inline-flex; align-items:center; gap:8px;">
                    <span style="font-size:12px; color:var(--text-secondary);">Quality:</span>
                    <input type="range" class="sc-quality-slider" data-id="${f.id}" min="10" max="100" value="${f.compressionQuality}" style="width:80px; accent-color:var(--accent);">
                    <span class="sc-quality-label" id="sc-quality-lbl-${f.id}" style="font-size:12px; min-width:30px; color:var(--text-primary); font-weight:600;">${f.compressionQuality}%</span>
                </div>`;
            } else if (window.currentMode === 'ai') {
                formatUI = `<span class="sc-ai-badge" style="font-size:12px; font-weight:600; padding:4px 8px; border-radius:12px; background:var(--accent-purple)15; color:var(--accent-purple);">✨ AI Summarize</span>`;
            } else {
                formatUI = `<button class="sc-format-btn ${targetBtnClass}" data-id="${f.id}">${targetLabel} ▾</button>`;
            }

            return `
                <div class="sc-file-item" data-id="${f.id}">
                    <div class="sc-file-icon">${getFileIcon(f.ext)}</div>
                    <div class="sc-file-info">
                        <div class="sc-file-name">${escapeHtml(f.file.name)}</div>
                        <div class="sc-file-meta">${formatFileSize(f.file.size)} · ${getFileCategory(f.ext)} File</div>
                    </div>
                    <div class="sc-file-actions">
                        ${statusHtml}
                        <span class="sc-format-badge" style="background: ${catColor}22; color: ${catColor}; border: 1px solid ${catColor}44;">
                            ${extUpper}
                        </span>
                        <span class="sc-arrow">→</span>
                        ${formatUI}
                        <button class="sc-remove-btn" data-id="${f.id}" title="Remove">✕</button>
                    </div>
                </div>
            `;
        }).join('');

        let allAction = 'Convert All';
        if (window.currentMode === 'compress') allAction = 'Compress All';
        if (window.currentMode === 'ai') allAction = 'Summarize All';

        const allSelected = (window.currentMode === 'compress' || window.currentMode === 'ai') ? true : files.every(f => f.selectedTarget);
        const anyConverting = files.some(f => f.status === 'converting');
        const convertAllDisabled = !allSelected || anyConverting ? 'disabled' : '';
        const pendingCount = files.filter(f => (f.selectedTarget || window.currentMode !== 'convert') && f.status !== 'done').length;

        box.innerHTML = `
            <div class="sc-file-list">
                ${itemsHtml}
            </div>
            <div class="sc-bottom-bar">
                <button class="sc-add-more-btn" id="sc-add-more-btn">+ Add more files</button>
                <button class="sc-convert-all-btn" id="sc-convert-all-btn" ${convertAllDisabled}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
                    </svg>
                    ${allAction} (${pendingCount})
                </button>
            </div>
        `;

        // Bind events
        box.querySelector('#sc-add-more-btn').addEventListener('click', openFilePicker);

        box.querySelector('#sc-convert-all-btn')?.addEventListener('click', convertAll);

        box.querySelectorAll('.sc-remove-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = parseInt(btn.dataset.id);
                files = files.filter(f => f.id !== id);
                if (files.length === 0) openDropdownId = null;
                render();
            });
        });

        box.querySelectorAll('.sc-convert-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = parseInt(btn.dataset.id);
                convertSingle(id);
            });
        });

        box.querySelectorAll('.sc-format-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = parseInt(btn.dataset.id);
                toggleFormatDropdown(id, btn);
            });
        });

        box.querySelectorAll('.sc-quality-slider').forEach(slider => {
            slider.addEventListener('input', (e) => {
                const id = parseInt(slider.dataset.id);
                const fileItem = files.find(f => f.id === id);
                if (fileItem) {
                    fileItem.compressionQuality = parseInt(e.target.value);
                    const lbl = document.getElementById('sc-quality-lbl-' + id);
                    if (lbl) lbl.textContent = fileItem.compressionQuality + '%';
                }
            });
        });
    }

    function getCategoryColor(ext) {
        const cat = getFileCategory(ext);
        switch (cat) {
            case 'Image':    return '#30d158';
            case 'Video':    return '#ff453a';
            case 'Audio':    return '#0a84ff';
            case 'Document': return '#ff9f0a';
            default:         return '#8e8e93';
        }
    }

    // ─── Format Dropdown ───────────────────────────────────────
    function toggleFormatDropdown(fileId, anchorBtn) {
        // Close existing
        closeDropdown();

        const fileItem = files.find(f => f.id === fileId);
        if (!fileItem) return;

        const mapping = FORMAT_MAP[fileItem.ext];
        if (!mapping || mapping.targets.length === 0) return;

        openDropdownId = fileId;

        // Group targets by category
        const groups = {};
        mapping.targets.forEach(t => {
            const info = FORMAT_INFO[t];
            if (!info) return;
            if (!groups[info.group]) groups[info.group] = [];
            groups[info.group].push({ ext: t, ...info });
        });

        let dropdownHtml = '<div class="sc-dropdown" id="sc-dropdown">';

        for (const [groupName, formats] of Object.entries(groups)) {
            dropdownHtml += `<div class="sc-dropdown-group">`;
            dropdownHtml += `<div class="sc-dropdown-group-title">${groupName}</div>`;
            dropdownHtml += `<div class="sc-dropdown-formats">`;
            formats.forEach(fmt => {
                const isSelected = fileItem.selectedTarget === fmt.ext;
                dropdownHtml += `
                    <button class="sc-dropdown-item ${isSelected ? 'selected' : ''}" data-format="${fmt.ext}">
                        ${fmt.label}
                    </button>
                `;
            });
            dropdownHtml += `</div></div>`;
        }

        dropdownHtml += '</div>';

        // Position dropdown
        const rect = anchorBtn.getBoundingClientRect();
        const dropdown = document.createElement('div');
        dropdown.id = 'sc-dropdown-wrapper';
        dropdown.className = 'sc-dropdown-wrapper';
        dropdown.innerHTML = dropdownHtml;
        dropdown.style.position = 'fixed';
        dropdown.style.top = (rect.bottom + 4) + 'px';
        dropdown.style.left = rect.left + 'px';
        dropdown.style.zIndex = '9999';

        document.body.appendChild(dropdown);

        // Ensure dropdown is within viewport
        requestAnimationFrame(() => {
            const ddEl = dropdown.querySelector('.sc-dropdown');
            if (ddEl) {
                const ddRect = ddEl.getBoundingClientRect();
                if (ddRect.right > window.innerWidth) {
                    dropdown.style.left = (window.innerWidth - ddRect.width - 12) + 'px';
                }
                if (ddRect.bottom > window.innerHeight) {
                    dropdown.style.top = (rect.top - ddRect.height - 4) + 'px';
                }
            }
        });

        // Bind format selection
        dropdown.querySelectorAll('.sc-dropdown-item').forEach(item => {
            item.addEventListener('click', async (e) => {
                e.stopPropagation();
                const chosenFormat = item.dataset.format;
                fileItem.selectedTarget = chosenFormat;
                if (fileItem.status === 'done' || fileItem.status === 'error') {
                    fileItem.status = null;
                }
                closeDropdown();
                render();

                // If >1 files and all share the same source format, offer to apply to all
                const hasOthersToUpdate = files.some(f => f.id !== fileItem.id && f.selectedTarget !== chosenFormat);
                if (allFilesSameFormat() && hasOthersToUpdate && typeof window.customConfirm === 'function') {
                    const srcLabel = normalizeExt(files[0].ext).toUpperCase();
                    const tgtLabel = (FORMAT_INFO[chosenFormat]?.label || chosenFormat.toUpperCase());
                    const applyAll = await window.customConfirm(
                        `All ${files.length} files are <strong>${srcLabel}</strong>. Do you want to change the output format for all of them to <strong>${tgtLabel}</strong>?`,
                        'Apply to All Files?',
                        '🔄'
                    );
                    if (applyAll) {
                        files.forEach(f => {
                            f.selectedTarget = chosenFormat;
                            if (f.status === 'done' || f.status === 'error') {
                                f.status = null;
                            }
                        });
                        render();
                        showToast(`Set output format to ${tgtLabel} for all ${files.length} files`, 'success');
                    }
                }
            });
        });

        // Close on click outside
        setTimeout(() => {
            document.addEventListener('click', handleOutsideClick);
        }, 10);
    }

    function handleOutsideClick(e) {
        const wrapper = document.getElementById('sc-dropdown-wrapper');
        if (wrapper && !wrapper.contains(e.target)) {
            closeDropdown();
        }
    }

    function closeDropdown() {
        const el = document.getElementById('sc-dropdown-wrapper');
        if (el) el.remove();
        document.querySelectorAll('.sc-modern-select-btn.open').forEach(b => b.classList.remove('open'));
        openDropdownId = null;
        document.removeEventListener('click', handleOutsideClick);
    }

    // ─── File Picker & Drop ────────────────────────────────────
    function openFilePicker() {
        const input = document.getElementById('sc-file-input');
        if (input) {
            input.value = '';
            input.click();
        }
    }

    function handleFiles(fileList) {
        for (const file of fileList) {
            const ext = getExtension(file.name);
            
            if (window.currentMode === 'compress') {
                if (!['jpg','jpeg','png','webp','heic','heif','pdf'].includes(ext)) {
                    showToast(`"${file.name}" — unsupported for compression`, 'warning');
                    continue;
                }
            } else if (window.currentMode === 'ai') {
                if (ext !== 'pdf') {
                    showToast(`"${file.name}" — AI currently supports PDF only`, 'warning');
                    continue;
                }
            } else {
                if (!FORMAT_MAP[ext]) {
                    showToast(`"${file.name}" — unsupported format`, 'warning');
                    continue;
                }
            }

            files.push({
                id: fileIdCounter++,
                file: file,
                ext: ext,
                selectedTarget: (window.currentMode === 'compress' || window.currentMode === 'ai') ? 'auto' : null,
                compressionQuality: 80, // Default quality for compress
                status: null,
            });
        }
        window.renderSmartConvert = render;
        render();
    }

    // ─── Convert Logic ─────────────────────────────────────────
    async function convertSingle(id) {
        const item = files.find(f => f.id === id);
        if (!item || (!item.selectedTarget && window.currentMode === 'convert') || item.status === 'converting') return;

        item.status = 'converting';
        render();

        try {
            if (window.currentMode === 'ai') {
                const result = await callConvertAPI(item.file, item.ext, item.selectedTarget, item.compressionQuality);
                if (window.customAlert) {
                    window.customAlert(`<div style="text-align:left; max-height:400px; overflow-y:auto; white-space:pre-wrap; font-size:14px; line-height:1.6;">${result.summary}</div>`, 'AI Summary for ' + item.file.name, '✨');
                } else {
                    alert('Summary:\n' + result.summary);
                }
                item.status = 'done';
            } else {
                const blob = await callConvertAPI(item.file, item.ext, item.selectedTarget, item.compressionQuality);
                let outName = item.file.name;
                if (window.currentMode === 'compress') outName = item.file.name.replace(/\.[^/.]+$/, "") + "-compressed." + item.ext;
                else outName = replaceExtension(item.file.name, item.selectedTarget);
                
                downloadBlob(blob, outName);
                item.status = 'done';
            }
        } catch (err) {
            console.error('Action error:', err);
            item.status = 'error';
            showToast(`Error handling ${item.file.name}: ${err.message}`, 'error');
        }
        window.renderSmartConvert = render;
        render();
    }

    async function convertAll() {
        const toConvert = files.filter(f => f.selectedTarget && f.status !== 'done' && f.status !== 'converting');
        if (toConvert.length === 0) return;

        if (toConvert.length > 1 && window.currentMode !== 'ai') {
            const modal = document.getElementById('modal-zip-download');
            if (modal) {
                modal.style.display = 'flex';
                return new Promise((resolve) => {
                    const btnZip = document.getElementById('btn-download-zip');
                    const btnMult = document.getElementById('btn-download-multiple');
                    const btnClose = modal.querySelector('.btn-cancel');
                    
                    const cleanup = () => {
                        modal.style.display = '';
                        modal.classList.remove('active');
                        btnZip.removeEventListener('click', onZip);
                        btnMult.removeEventListener('click', onMult);
                        if (btnClose) btnClose.removeEventListener('click', onCancel);
                        modal.removeEventListener('click', onModalClick);
                    };

                    const onCancel = () => {
                        cleanup();
                        resolve();
                    };

                    const onZip = async () => {
                        cleanup();
                        await processAllAsZip(toConvert);
                        resolve();
                    };

                    const onMult = async () => {
                        cleanup();
                        for (const item of toConvert) {
                            await convertSingle(item.id);
                        }
                        resolve();
                    };

                    const onModalClick = (e) => {
                        if (e.target === modal) {
                            cleanup();
                            resolve(); // cancelled
                        }
                    };

                    btnZip.addEventListener('click', onZip);
                    btnMult.addEventListener('click', onMult);
                    if (btnClose) btnClose.addEventListener('click', onCancel);
                    modal.addEventListener('click', onModalClick);
                });
            }
        }

        for (const item of toConvert) {
            await convertSingle(item.id);
        }
    }

    async function processAllAsZip(toConvert) {
        if (!window.JSZip) {
            showToast('JSZip library not loaded.', 'error');
            return;
        }

        const zip = new JSZip();
        let hasError = false;

        for (const item of toConvert) {
            item.status = 'converting';
            render();
            try {
                const blob = await callConvertAPI(item.file, item.ext, item.selectedTarget, item.compressionQuality);
                let outName = item.file.name;
                if (window.currentMode === 'compress') outName = item.file.name.replace(/\.[^/.]+$/, "") + "-compressed." + item.ext;
                else outName = replaceExtension(item.file.name, item.selectedTarget);
                
                zip.file(outName, blob);
                item.status = 'done';
            } catch (err) {
                console.error('Action error:', err);
                item.status = 'error';
                showToast(`Error handling ${item.file.name}: ${err.message}`, 'error');
                hasError = true;
            }
            render();
        }

        if (toConvert.some(f => f.status === 'done')) {
            showToast('Zipping files...', 'info');
            try {
                const zipBlob = await zip.generateAsync({ type: 'blob' });
                downloadBlob(zipBlob, `FileForge_Batch_${Date.now()}.zip`);
            } catch (err) {
                console.error('ZIP error:', err);
                showToast('Failed to generate ZIP.', 'error');
            }
        }
        
        if (hasError) {
            showToast('Some files failed to process.', 'warning');
        } else {
            showToast('Batch process complete!', 'success');
        }
    }

    async function callConvertAPI(file, sourceExt, targetExt, quality) {
        const formData = new FormData();
        formData.append('file', file);

        let url = '';

        if (window.currentMode === 'ai') {
            url = '/api/ai/summarize-pdf';
            const resp = await fetch(url, { method: 'POST', body: formData });
            if (!resp.ok) {
                const errJson = await resp.json().catch(()=>({}));
                throw new Error(errJson.detail || resp.statusText);
            }
            return await resp.json();
        }

        if (window.currentMode === 'compress') {
            if (['jpg','jpeg','png','webp','heic','heif','avif'].includes(sourceExt)) {
                url = '/api/image/compress';
            } else if (sourceExt === 'pdf') {
                url = '/api/pdf/compress';
            }
            formData.append('quality', quality || 80);
        } else {
            const srcCat = getFileCategory(sourceExt);
            const tgtInfo = FORMAT_INFO[targetExt];

            // Route to the correct API
            if (srcCat === 'Image' && targetExt === 'pdf') {
                // Image → PDF
                url = '/api/image/convert';
                formData.append('target_format', 'pdf');
            } else if (srcCat === 'Image' && ['jpg', 'png', 'webp', 'avif', 'ico'].includes(targetExt)) {
                url = '/api/image/convert';
                formData.append('target_format', targetExt);
            } else if (srcCat === 'Video' || srcCat === 'Audio') {
                url = '/api/media/convert';
                formData.append('target_format', targetExt);
            } else if (sourceExt === 'pdf' && ['jpg', 'jpeg', 'png'].includes(targetExt)) {
                url = '/api/pdf/to-image';
                formData.append('target_format', targetExt === 'jpg' ? 'jpeg' : targetExt);
            } else if (sourceExt === 'pdf' && targetExt === 'docx') {
                url = '/api/pdf/to-word';
            } else if (['doc', 'docx'].includes(sourceExt) && targetExt === 'pdf') {
                url = '/api/pdf/word-to-pdf';
            } else if (['xls', 'xlsx'].includes(sourceExt) && targetExt === 'pdf') {
                url = '/api/pdf/excel-to-pdf';
            } else {
                throw new Error(`Conversion ${sourceExt} → ${targetExt} not supported`);
            }
        }

        const resp = await fetch(url, { method: 'POST', body: formData });

        if (!resp.ok) {
            const errText = await resp.text();
            throw new Error(errText || `Server error ${resp.status}`);
        }

        const contentType = resp.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            const json = await resp.json();
            if (json.error) throw new Error(json.error);
            throw new Error('Unexpected JSON response');
        }

        return await resp.blob();
    }

    function replaceExtension(filename, newExt) {
        const base = filename.replace(/\.[^.]+$/, '');
        return `${base}.${newExt}`;
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function showToast(msg, type) {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, type);
        } else {
            console.warn('[Toast]', type, msg);
        }
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ─── Init ──────────────────────────────────────────────────
    function init() {
        const box = document.getElementById('smart-convert-box');
        if (!box) return;

        // Drag & drop (disabled in Fetch mode)
        box.addEventListener('dragover', (e) => {
            if (window.currentMode === 'fetch') return;
            e.preventDefault();
            e.stopPropagation();
            box.classList.add('drag-over');
        });

        box.addEventListener('dragenter', (e) => {
            if (window.currentMode === 'fetch') return;
            e.preventDefault();
            e.stopPropagation();
            box.classList.add('drag-over');
        });

        box.addEventListener('dragleave', (e) => {
            if (window.currentMode === 'fetch') return;
            e.preventDefault();
            e.stopPropagation();
            // Only remove if leaving the box itself
            if (!box.contains(e.relatedTarget)) {
                box.classList.remove('drag-over');
            }
        });

        box.addEventListener('drop', (e) => {
            if (window.currentMode === 'fetch') return;
            e.preventDefault();
            e.stopPropagation();
            box.classList.remove('drag-over');
            if (e.dataTransfer.files.length) {
                handleFiles(e.dataTransfer.files);
            }
        });

        // File input
        const fileInput = document.getElementById('sc-file-input');
        if (fileInput) {
            fileInput.addEventListener('change', (e) => {
                if (e.target.files.length) {
                    handleFiles(e.target.files);
                }
            });
        }

        window.renderSmartConvert = render;
        render();
    }

    // Auto-init when DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
