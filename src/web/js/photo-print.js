// photo-print.js — prints one image alone on the sheet, through the system's
// own print dialog: a hidden frame holds only the image, fitted to the page,
// and that frame is printed rather than the app. The frame goes once the
// dialog is closed, or at the next print if the browser never says so.

function printImage(src, { title, landscape }) {
    document.querySelectorAll('iframe.print-frame').forEach(f => f.remove());
    const frame = document.createElement('iframe');
    frame.className = 'print-frame';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position: fixed; width: 0; height: 0; border: 0; visibility: hidden';
    frame.srcdoc = printPageHTML(src, title, landscape);
    frame.addEventListener('load', () => {
        const w = frame.contentWindow;
        w.addEventListener('afterprint', () => frame.remove(), { once: true });
        w.focus();
        w.print();
    }, { once: true });
    document.body.appendChild(frame);
}

// The image contained in the page area; the title is the name a PDF gets.
function printPageHTML(src, title, landscape) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>@page { size: ${landscape ? 'landscape' : 'portrait'}; margin: 10mm }
html, body { margin: 0; height: 100% }
img { display: block; width: 100%; height: 100%; object-fit: contain }</style>
</head><body><img src="${escapeHtml(src)}" alt=""></body></html>`;
}
