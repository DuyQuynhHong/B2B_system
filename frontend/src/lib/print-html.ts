export function printHtml(html: string) {
  const frame = document.createElement('iframe');

  frame.title = 'In hóa đơn';
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.onload = () => {
    const target = frame.contentWindow;

    target?.addEventListener('afterprint', () => frame.remove(), { once: true });
    target?.print();
  };

  frame.srcdoc = html;
  document.body.append(frame);
}
