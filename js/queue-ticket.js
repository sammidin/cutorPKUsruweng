/**
 * queue-ticket.js — Ticket Image Generation (html2canvas)
 */

function loadHtml2Canvas() {
  return new Promise(resolve => {
    if (window.html2canvas) { resolve(); return; }
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
    s.onload = resolve;
    document.head.appendChild(s);
  });
}

/**
 * Generate a PNG image of the ticket card element
 * @param {HTMLElement} el - The ticket card DOM element
 * @returns {Promise<string>} - Data URL of the image
 */
export async function generateTicketImage(el) {
  await loadHtml2Canvas();
  const canvas = await html2canvas(el, {
    backgroundColor: '#1a1a2e',
    scale: 2,
    useCORS: true,
    allowTaint: true,
    logging: false,
  });
  return canvas.toDataURL('image/png');
}
