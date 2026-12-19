// PDF.js Worker konfigurieren
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// Anwendungszustand
const state = {
    pdfDoc: null,
    currentPage: 1,
    totalPages: 0,
    images: [],
    currentImageUrl: null,
    pdfMode: 'canvas', // 'canvas' oder 'text'
    searchQuery: '',
    searchMatches: [], // { page: number, matchIndex: number }
    searchIndex: -1,
    pageTextCache: new Map(),
    searchToken: 0,
    pdfZoom: 1,
    imageZoom: 1
};

// DOM-Elemente
const elements = {
    pdfInput: document.getElementById('pdfInput'),
    imageInput: document.getElementById('imageInput'),
    documentSelect: document.getElementById('documentSelect'),
    statusText: document.getElementById('statusText'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    pageInput: document.getElementById('pageInput'),
    pageCount: document.getElementById('pageCount'),
    pdfCanvas: document.getElementById('pdfCanvas'),
    pdfTextOutput: document.getElementById('pdfTextOutput'),
    pdfContentArea: document.getElementById('pdfContentArea'),
    pdfPlaceholder: document.getElementById('pdfPlaceholder'),
    imageDisplay: document.getElementById('imageDisplay'),
    imagePlaceholder: document.getElementById('imagePlaceholder'),
    currentImageName: document.getElementById('currentImageName'),
    modeRadios: document.querySelectorAll('input[name="pdfMode"]'),
    toggleSearchBtn: document.getElementById('toggleSearchBtn'),
    searchPanel: document.getElementById('searchPanel'),
    helpBtn: document.getElementById('helpBtn'),
    helpDialog: document.getElementById('helpDialog'),
    helpCloseBtn: document.getElementById('helpCloseBtn'),
    searchInput: document.getElementById('searchInput'),
    searchPrevBtn: document.getElementById('searchPrevBtn'),
    searchNextBtn: document.getElementById('searchNextBtn'),
    searchStatus: document.getElementById('searchStatus'),
    pdfZoomOutBtn: document.getElementById('pdfZoomOutBtn'),
    pdfZoomResetBtn: document.getElementById('pdfZoomResetBtn'),
    pdfZoomInBtn: document.getElementById('pdfZoomInBtn'),
    imageZoomOutBtn: document.getElementById('imageZoomOutBtn'),
    imageZoomResetBtn: document.getElementById('imageZoomResetBtn'),
    imageZoomInBtn: document.getElementById('imageZoomInBtn'),
    imageContentArea: document.getElementById('imageContentArea')
};

// Event-Listener initialisieren
function init() {
    applyPdfCanvasZoom();

    if (elements.pdfInput) {
        elements.pdfInput.addEventListener('change', handlePdfUpload);
    }
    if (elements.imageInput) {
        elements.imageInput.addEventListener('change', handleImageUpload);
    }
    if (elements.documentSelect) {
        elements.documentSelect.addEventListener('change', handleDocumentSelection);
    }
    
    elements.prevBtn.addEventListener('click', () => changePage(state.currentPage - 1));
    elements.nextBtn.addEventListener('click', () => changePage(state.currentPage + 1));
    
    elements.pageInput.addEventListener('change', (e) => {
        const targetPage = parseInt(e.target.value, 10);
        if (!isNaN(targetPage)) {
            changePage(targetPage);
        }
    });

    // Umschalten zwischen PDF-Grafikansicht und reinem Text
    elements.modeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            state.pdfMode = e.target.value;
            renderCurrentView();
        });
    });

    // Suche
    elements.toggleSearchBtn.addEventListener('click', toggleSearchPanel);
    elements.searchInput.addEventListener('input', (e) => {
        scheduleSearch(e.target.value);
    });
    elements.searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) {
                navigateSearch(-1);
            } else if (state.searchMatches.length > 0) {
                navigateSearch(1);
            } else {
                runSearch(e.target.value);
            }
        } else if (e.key === 'Escape') {
            closeSearchPanel();
        }
    });
    elements.searchPrevBtn.addEventListener('click', () => navigateSearch(-1));
    elements.searchNextBtn.addEventListener('click', () => navigateSearch(1));

    elements.helpBtn.addEventListener('click', () => elements.helpDialog.showModal());
    elements.helpCloseBtn.addEventListener('click', () => elements.helpDialog.close());
    elements.helpDialog.addEventListener('click', (event) => {
        if (event.target === elements.helpDialog) {
            elements.helpDialog.close();
        }
    });
    elements.helpDialog.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            elements.helpDialog.close();
        }
    });

    elements.pdfZoomOutBtn.addEventListener('click', () => changePdfZoom(-0.25));
    elements.pdfZoomInBtn.addEventListener('click', () => changePdfZoom(0.25));
    elements.pdfZoomResetBtn.addEventListener('click', () => setPdfZoom(1));

    elements.imageZoomOutBtn.addEventListener('click', () => changeImageZoom(-0.25));
    elements.imageZoomInBtn.addEventListener('click', () => changeImageZoom(0.25));
    elements.imageZoomResetBtn.addEventListener('click', () => setImageZoom(1));

    elements.imageDisplay.addEventListener('load', applyImageZoom);
    window.addEventListener('resize', () => {
        applyImageZoom();
    });

    // Tastaturnavigation (Pfeiltasten links/rechts)
    document.addEventListener('keydown', (e) => {
        const tag = document.activeElement && document.activeElement.tagName;
        if (document.activeElement === elements.pageInput || document.activeElement === elements.searchInput ||
            tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.key === 'ArrowLeft') changePage(state.currentPage - 1);
        if (e.key === 'ArrowRight') changePage(state.currentPage + 1);
    });

}

async function handleDocumentSelection(event) {
    const value = event.target.value;
    if (!value) return;

    const pdfUrl = new URL(`${encodeURIComponent(value)}.PDF`, window.location.href);
    const pagesUrl = new URL(`seiten${encodeURIComponent(value)}/`, window.location.href);

    try {
        elements.statusText.textContent = `Lade ${event.target.selectedOptions[0].textContent}...`;
        elements.documentSelect.disabled = true;
        const pdfResponse = await fetch(pdfUrl);
        if (!pdfResponse.ok) {
            throw new Error(`PDF nicht gefunden: ${pdfUrl.pathname}`);
        }
        await loadPdfArrayBuffer(await pdfResponse.arrayBuffer());
        state.images = [];
        renderImageForPage(state.currentPage);
        await loadPageImages(pagesUrl);
        updateStatus();
    } catch (error) {
        console.error('Fehler beim Laden des ausgewählten Dokuments:', error);
        elements.statusText.textContent = `Fehler beim Laden: ${error.message}`;
    } finally {
        elements.documentSelect.disabled = false;
    }
}

async function loadPdfArrayBuffer(arrayBuffer) {
    state.pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    state.totalPages = state.pdfDoc.numPages;
    state.currentPage = 1;
    state.pageTextCache.clear();
    resetSearchState();

    elements.pageCount.textContent = state.totalPages;
    elements.pageInput.max = state.totalPages;
    elements.pageInput.disabled = false;
    elements.pdfPlaceholder.classList.add('hidden');

    updateStatus();
    renderCurrentView();
}

async function loadPageImages(directoryUrl) {
    if (!directoryUrl.pathname.endsWith('/')) {
        directoryUrl = new URL(`${directoryUrl.href}/`);
    }
    let imageUrls = [];

    // Optional: pages/manifest.json mit Dateinamen in Reihenfolge
    try {
        const manifestUrl = new URL('manifest.json', directoryUrl);
        const manifestResponse = await fetch(manifestUrl);
        if (manifestResponse.ok) {
            const manifest = await manifestResponse.json();
            if (Array.isArray(manifest)) {
                imageUrls = manifest;
            } else if (Array.isArray(manifest.files)) {
                imageUrls = manifest.files;
            }
        }
    } catch (error) {
        console.warn('Seitenmanifest konnte nicht geladen werden; versuche Verzeichnisliste:', error);
    }

    if (imageUrls.length === 0) {
        const directoryResponse = await fetch(directoryUrl);
        if (!directoryResponse.ok) {
            throw new Error(`Seitenordner nicht gefunden: ${directoryUrl.pathname}`);
        }
        const contentType = directoryResponse.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
            const html = await directoryResponse.text();
            const documentFragment = new DOMParser().parseFromString(html, 'text/html');
            imageUrls = Array.from(documentFragment.querySelectorAll('a'))
                .map(link => link.getAttribute('href'))
                .filter(href => href && !href.startsWith('?') && !href.startsWith('/') &&
                    /\.(jpe?g|png|webp)$/i.test(href));
        }
    }

    if (imageUrls.length === 0) {
        throw new Error(`Keine Seitenbilder im Ordner ${directoryUrl.pathname} gefunden.`);
    }

    state.images = imageUrls.map(entry => {
        const name = typeof entry === 'string' ? entry : String(entry);
        const url = new URL(name, directoryUrl).href;
        return {
            name: name.split('/').pop(),
            url
        };
    }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    renderImageForPage(state.currentPage);
}

// PDF-Datei laden
async function handlePdfUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
        const arrayBuffer = await file.arrayBuffer();
        await loadPdfArrayBuffer(arrayBuffer);
    } catch (error) {
        console.error('Fehler beim Laden des PDFs:', error);
        alert('Das PDF konnte nicht geladen werden.');
    }
}

// Bilder / Ordner laden
function handleImageUpload(event) {
    state.images = Array.from(event.target.files)
        .filter(file => file.type.startsWith('image/'))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    updateStatus();
    renderImageForPage(state.currentPage);
}

// Statusanzeige aktualisieren
function updateStatus() {
    const pdfStatus = state.pdfDoc ? `PDF geladen (${state.totalPages} Seiten)` : 'Kein PDF';
    const imgStatus = `${state.images.length} Bilder geladen`;
    elements.statusText.textContent = `${pdfStatus} | ${imgStatus}`;
}

// Seite wechseln
async function changePage(newPage) {
    if (!state.pdfDoc && state.images.length === 0) return;

    const max = state.totalPages || state.images.length;
    if (newPage < 1) newPage = 1;
    if (newPage > max) newPage = max;

    state.currentPage = newPage;
    elements.pageInput.value = state.currentPage;

    await renderCurrentView();
}

// Navigation-Buttons aktivieren/deaktivieren
function updateNavButtons() {
    const max = state.totalPages || state.images.length;
    elements.prevBtn.disabled = state.currentPage <= 1;
    elements.nextBtn.disabled = state.currentPage >= max || max === 0;
}

function setPdfZoom(zoom) {
    state.pdfZoom = Math.min(3, Math.max(0.5, zoom));
    elements.pdfZoomResetBtn.textContent = `${Math.round(state.pdfZoom * 100)}%`;
    elements.pdfTextOutput.style.fontSize = `${state.pdfZoom}rem`;
    applyPdfCanvasZoom();

    if (state.pdfDoc) {
        renderPdfPage(state.currentPage);
    }
}

function applyPdfCanvasZoom() {
    elements.pdfCanvas.style.width = `${state.pdfZoom * 100}%`;
    elements.pdfCanvas.style.height = 'auto';
    elements.pdfCanvas.style.maxWidth = 'none';
    elements.pdfContentArea.style.justifyContent = state.pdfZoom > 1 ? 'flex-start' : 'center';
}

function changePdfZoom(delta) {
    setPdfZoom(state.pdfZoom + delta);
}

function setImageZoom(zoom) {
    state.imageZoom = Math.min(4, Math.max(0.5, zoom));
    elements.imageZoomResetBtn.textContent = `${Math.round(state.imageZoom * 100)}%`;
    applyImageZoom();
}

function changeImageZoom(delta) {
    setImageZoom(state.imageZoom + delta);
}

function applyImageZoom() {
    if (elements.imageDisplay.classList.contains('hidden') ||
        !elements.imageDisplay.naturalWidth ||
        !elements.imageDisplay.naturalHeight) {
        return;
    }

    const padding = window.innerWidth <= 768 ? 16 : 32;
    const availableWidth = Math.max(1, elements.imageContentArea.clientWidth - padding);
    const availableHeight = Math.max(1, elements.imageContentArea.clientHeight - padding);
    const fitScale = Math.min(
        availableWidth / elements.imageDisplay.naturalWidth,
        availableHeight / elements.imageDisplay.naturalHeight
    );
    const displayScale = fitScale * state.imageZoom;

    elements.imageDisplay.style.width = `${Math.round(elements.imageDisplay.naturalWidth * displayScale)}px`;
    elements.imageDisplay.style.height = `${Math.round(elements.imageDisplay.naturalHeight * displayScale)}px`;
}

// Aktuelle Seite (PDF + Bild) rendern
async function renderCurrentView() {
    updateNavButtons();
    if (state.pdfDoc) {
        await renderPdfPage(state.currentPage);
    }
    renderImageForPage(state.currentPage);
}

function toggleSearchPanel() {
    const willOpen = elements.searchPanel.classList.contains('hidden');
    elements.searchPanel.classList.toggle('hidden', !willOpen);
    elements.toggleSearchBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
        elements.searchInput.focus();
        elements.searchInput.select();
    }
}

function closeSearchPanel() {
    elements.searchPanel.classList.add('hidden');
    elements.toggleSearchBtn.setAttribute('aria-expanded', 'false');
}

function resetSearchState() {
    state.searchQuery = '';
    state.searchMatches = [];
    state.searchIndex = -1;
    state.searchToken += 1;
    elements.searchInput.value = '';
    updateSearchUI();
}

function scheduleSearch(query) {
    state.searchQuery = query;
    window.clearTimeout(scheduleSearch._timer);
    scheduleSearch._timer = window.setTimeout(() => {
        runSearch(query);
    }, 250);
}

function normalizeSearchText(text) {
    return (text || '').replace(/\s+/g, ' ').trim();
}

async function getPageText(pageNum) {
    if (state.pageTextCache.has(pageNum)) {
        return state.pageTextCache.get(pageNum);
    }
    const page = await state.pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    let lastY = null;
    let text = '';
    for (const item of textContent.items) {
        if (lastY !== null && Math.abs(lastY - item.transform[5]) > 5) {
            text += '\n';
        } else if (text && !text.endsWith('\n')) {
            text += ' ';
        }
        text += item.str;
        lastY = item.transform[5];
    }
    const normalized = normalizeSearchText(text);
    state.pageTextCache.set(pageNum, normalized);
    return normalized;
}

async function runSearch(query) {
    const trimmed = (query || '').trim();
    state.searchQuery = query;
    state.searchMatches = [];
    state.searchIndex = -1;

    if (!trimmed) {
        updateSearchUI();
        renderCurrentView();
        return;
    }
    if (!state.pdfDoc) {
        elements.searchStatus.textContent = 'Kein PDF geladen';
        updateSearchUI();
        return;
    }

    const token = ++state.searchToken;
    const needle = trimmed.toLocaleLowerCase();
    elements.searchStatus.textContent = 'Suche...';
    elements.searchPrevBtn.disabled = true;
    elements.searchNextBtn.disabled = true;

    const matches = [];
    for (let pageNum = 1; pageNum <= state.pdfDoc.numPages; pageNum++) {
        const text = await getPageText(pageNum);
        if (token !== state.searchToken) return; // abgebrochen
        const haystack = text.toLocaleLowerCase();
        let fromIndex = 0;
        let matchIndex = 0;
        while (true) {
            const found = haystack.indexOf(needle, fromIndex);
            if (found === -1) break;
            matches.push({ page: pageNum, matchIndex, index: found });
            matchIndex += 1;
            fromIndex = found + Math.max(needle.length, 1);
        }
    }

    if (token !== state.searchToken) return;
    state.searchMatches = matches;

    if (matches.length === 0) {
        updateSearchUI();
        renderCurrentView();
        return;
    }

    // Zur ersten Fundstelle ab aktueller Seite springen, sonst zur ersten insgesamt
    let target = matches.findIndex(m => m.page >= state.currentPage);
    if (target === -1) target = 0;
    state.searchIndex = target;
    await goToSearchMatch(state.searchIndex);
}

async function goToSearchMatch(index) {
    if (!state.searchMatches.length) {
        updateSearchUI();
        return;
    }
    const total = state.searchMatches.length;
    state.searchIndex = ((index % total) + total) % total;
    const match = state.searchMatches[state.searchIndex];
    if (match.page !== state.currentPage) {
        await changePage(match.page);
    } else {
        await renderCurrentView();
    }
    updateSearchUI();
}

function navigateSearch(direction) {
    if (!state.searchMatches.length) return;
    goToSearchMatch(state.searchIndex + direction);
}

function updateSearchUI() {
    const query = (state.searchQuery || '').trim();
    const count = state.searchMatches.length;
    if (!query) {
        elements.searchStatus.textContent = 'Keine Suche';
    } else if (!state.pdfDoc) {
        elements.searchStatus.textContent = 'Kein PDF geladen';
    } else if (count === 0) {
        elements.searchStatus.textContent = '0 Treffer';
    } else {
        const m = state.searchMatches[state.searchIndex];
        elements.searchStatus.textContent = (state.searchIndex + 1) + ' / ' + count + ' Treffer (Seite ' + m.page + ')';
    }
    const hasMatches = count > 0;
    elements.searchPrevBtn.disabled = !hasMatches;
    elements.searchNextBtn.disabled = !hasMatches;
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildHighlightedText(text, query, activeMatchIndex) {
    const safeText = text || '';
    const trimmed = (query || '').trim();
    if (!trimmed) return escapeHtml(safeText);

    const lowerText = safeText.toLocaleLowerCase();
    const lowerQuery = trimmed.toLocaleLowerCase();
    let result = '';
    let cursor = 0;
    let matchIndex = 0;
    while (true) {
        const found = lowerText.indexOf(lowerQuery, cursor);
        if (found === -1) {
            result += escapeHtml(safeText.slice(cursor));
            break;
        }
        result += escapeHtml(safeText.slice(cursor, found));
        const original = safeText.slice(found, found + trimmed.length);
        const cls = matchIndex === activeMatchIndex ? 'search-hit active' : 'search-hit';
        result += '<mark class="' + cls + '">' + escapeHtml(original) + '</mark>';
        cursor = found + trimmed.length;
        matchIndex += 1;
        if (trimmed.length === 0) break;
    }
    return result || escapeHtml(safeText);
}

// PDF-Seite rendern (entweder als Canvas oder als extrahierter Text)
async function renderPdfPage(pageNum) {
    const page = await state.pdfDoc.getPage(pageNum);

    const query = (state.searchQuery || '').trim();
    const activeMatch = (query && state.searchMatches[state.searchIndex] && state.searchMatches[state.searchIndex].page === pageNum)
        ? state.searchMatches[state.searchIndex].matchIndex
        : -1;

    // Im Textmodus oder bei aktiver Suche Textansicht mit Hervorhebung zeigen
    if (state.pdfMode === 'text' || query) {
        elements.pdfCanvas.classList.add('hidden');
        elements.pdfTextOutput.classList.remove('hidden');

        const textContent = await page.getTextContent();
        let lastY = null;
        let text = '';
        for (const item of textContent.items) {
            if (lastY !== null && Math.abs(lastY - item.transform[5]) > 5) {
                text += '\n';
            } else if (text && !text.endsWith('\n')) {
                text += ' ';
            }
            text += item.str;
            lastY = item.transform[5];
        }
        const normalized = normalizeSearchText(text);
        state.pageTextCache.set(pageNum, normalized);
        const displayText = text.trim() || '[Kein auslesbarer Text auf dieser Seite]';
        if (query) {
            elements.pdfTextOutput.innerHTML = buildHighlightedText(displayText, query, activeMatch);
            if (activeMatch >= 0) {
                requestAnimationFrame(() => {
                    const active = elements.pdfTextOutput.querySelector('.search-hit.active');
                    if (active) active.scrollIntoView({ block: 'center' });
                });
            }
        } else {
            elements.pdfTextOutput.textContent = displayText;
        }
        return;
    }

    elements.pdfTextOutput.classList.add('hidden');
    elements.pdfCanvas.classList.remove('hidden');

    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = elements.pdfCanvas;
    const context = canvas.getContext('2d');

    canvas.height = viewport.height;
    canvas.width = viewport.width;
    applyPdfCanvasZoom();

    await page.render({
        canvasContext: context,
        viewport: viewport
    }).promise;
}
// Bild an derselben Position in der nach Namen sortierten Liste anzeigen
function renderImageForPage(pageNum) {
    // Vorherige Object-URL freigeben, um Speicherlecks zu vermeiden
    if (state.currentImageUrl) {
        URL.revokeObjectURL(state.currentImageUrl);
        state.currentImageUrl = null;
    }

    const matchedFile = state.images[pageNum - 1];

    if (matchedFile) {
        if (matchedFile.url) {
            elements.imageDisplay.src = matchedFile.url;
        } else {
            state.currentImageUrl = URL.createObjectURL(matchedFile);
            elements.imageDisplay.src = state.currentImageUrl;
        }
        elements.imageDisplay.classList.remove('hidden');
        elements.imagePlaceholder.classList.add('hidden');
        elements.currentImageName.textContent = matchedFile.name;
    } else {
        elements.imageDisplay.classList.add('hidden');
        elements.imagePlaceholder.classList.remove('hidden');
        elements.imagePlaceholder.textContent = `Kein Bild an Position ${pageNum} in der sortierten Bildliste gefunden.`;
        elements.currentImageName.textContent = `-`;
    }
}

// App starten
init();