// Print a single rendered statement. Never copy the payroll directory or form controls.
export function printPayslip(article) {
  const frame = document.createElement("iframe");
  frame.title = "Payslip print view";
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    doc.title = "Payslip";
    const style = doc.createElement("style");
    style.textContent = `
 @page { margin: 18mm }
 body { font: 11pt system-ui; color:#10263f; overflow-wrap:anywhere }
 h3 { border-bottom:2px solid #115e59; padding-bottom:1em }
 dl div { display:flex; justify-content:space-between; border-bottom:1px solid #ddd; padding:.6em 0; break-inside:avoid }
 dl div:last-child { font-weight:bold }
 dd { font-variant-numeric:tabular-nums; white-space:nowrap }
 `;
    doc.head.appendChild(style);
    doc.body.appendChild(article.cloneNode(true));
    frame.contentWindow.addEventListener("afterprint", () => frame.remove(), { once: true });
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}
