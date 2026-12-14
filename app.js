// PDF.js Worker konfigurieren
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// Anwendungszustand
const state = {
    pdfDoc: null,
    currentPage: 1,
    totalPages: 0,
    images: [],
    currentImageUrl: null,
    pdfMode: 'canvas' // 'canvas' oder 'text'
};

// DOM-Elemente
const elements = {
    pdfInput: document.getElementById('pdfInput'),
    imageInput: document.getElementById('imageInput'),
    statusText: document.getElementById('statusText'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    pageInput: document.getElementById('pageInput'),
    pageCount: document.getElementById('pageCount'),
    pdfCanvas: document.getElementById('pdfCanvas'),
    pdfTextOutput: document.getElementById('pdfTextOutput'),
    pdfPlaceholder: document.getElementById('pdfPlaceholder'),
    imageDisplay: document.getElementById('imageDisplay'),
    imagePlaceholder: document.getElementById('imagePlaceholder'),
    currentImageName: document.getElementById('currentImageName'),
    modeRadios: document.querySelectorAll('input[name="pdfMode"]')
};

// Event-Listener initialisieren
function init() {
    elements.pdfInput.addEventListener('change', handlePdfUpload);
    elements.imageInput.addEventListener('change', handleImageUpload);
    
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

    // Tastaturnavigation (Pfeiltasten links/rechts)
    document.addEventListener('keydown', (e) => {
        if (document.activeElement === elements.pageInput) return;
        if (e.key === 'ArrowLeft') changePage(state.currentPage - 1);
        if (e.key === 'ArrowRight') changePage(state.currentPage + 1);
    });
}

// PDF-Datei laden
async function handlePdfUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
        const arrayBuffer = await file.arrayBuffer();
        state.pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        state.totalPages = state.pdfDoc.numPages;
        state.currentPage = 1;

        elements.pageCount.textContent = state.totalPages;
        elements.pageInput.max = state.totalPages;
        elements.pageInput.disabled = false;
        elements.pdfPlaceholder.classList.add('hidden');

        updateStatus();
        renderCurrentView();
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
function changePage(newPage) {
    if (!state.pdfDoc && state.images.length === 0) return;

    const max = state.totalPages || state.images.length;
    if (newPage < 1) newPage = 1;
    if (newPage > max) newPage = max;

    state.currentPage = newPage;
    elements.pageInput.value = state.currentPage;

    renderCurrentView();
}

// Navigation-Buttons aktivieren/deaktivieren
function updateNavButtons() {
    const max = state.totalPages || state.images.length;
    elements.prevBtn.disabled = state.currentPage <= 1;
    elements.nextBtn.disabled = state.currentPage >= max || max === 0;
}

// Aktuelle Seite (PDF + Bild) rendern
async function renderCurrentView() {
    updateNavButtons();
    if (state.pdfDoc) {
        await renderPdfPage(state.currentPage);
    }
    renderImageForPage(state.currentPage);
}

// PDF-Seite rendern (entweder als Canvas oder als extrahierter Text)
async function renderPdfPage(pageNum) {
    const page = await state.pdfDoc.getPage(pageNum);

    if (state.pdfMode === 'canvas') {
        elements.pdfTextOutput.classList.add('hidden');
        elements.pdfCanvas.classList.remove('hidden');

        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = elements.pdfCanvas;
        const context = canvas.getContext('2d');

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({
            canvasContext: context,
            viewport: viewport
        }).promise;
    } else {
        elements.pdfCanvas.classList.add('hidden');
        elements.pdfTextOutput.classList.remove('hidden');

        const textContent = await page.getTextContent();
        // Text-Items sinnvoll mit Zeilenumbrüchen zusammenfügen
        let lastY = null;
        let text = '';
        for (const item of textContent.items) {
            if (lastY !== null && Math.abs(lastY - item.transform[5]) > 5) {
                text += '\n';
            }
            text += item.str + ' ';
            lastY = item.transform[5];
        }
        elements.pdfTextOutput.textContent = text.trim() || '[Kein auslesbarer Text auf dieser Seite]';
    }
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
        state.currentImageUrl = URL.createObjectURL(matchedFile);
        elements.imageDisplay.src = state.currentImageUrl;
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