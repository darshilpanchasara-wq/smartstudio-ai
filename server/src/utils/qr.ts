import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';

export async function generateEventQrDataUrl(portalUrl: string): Promise<string> {
  return QRCode.toDataURL(portalUrl, {
    width: 512,
    margin: 2,
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });
}

export async function generateQrPosterPdf(options: {
  studioName: string;
  eventTitle: string;
  eventDate: string;
  eventCode: string;
  portalUrl: string;
  qrDataUrl: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 130).fill('#111827');
    doc.fillColor('#FFFFFF').fontSize(24).font('Helvetica-Bold').text(options.studioName, 50, 42);
    doc
      .fillColor('#CABEFF')
      .fontSize(12)
      .font('Helvetica')
      .text('SmartStudio AI — Every Memory, Automatically Found.', 50, 76);

    // Event details
    doc.fillColor('#111827').fontSize(26).font('Helvetica-Bold').text(options.eventTitle, 50, 170, {
      align: 'center',
    });
    doc.fillColor('#64748B').fontSize(13).font('Helvetica').text(options.eventDate, 50, 208, {
      align: 'center',
    });

    // QR Code image
    const qrBase64 = options.qrDataUrl.replace(/^data:image\/\w+;base64,/, '');
    const qrBuffer = Buffer.from(qrBase64, 'base64');
    const qrSize = 260;
    const qrX = (doc.page.width - qrSize) / 2;
    doc.roundedRect(qrX - 18, 250, qrSize + 36, qrSize + 36, 16).lineWidth(2).stroke('#E2E8F0');
    doc.image(qrBuffer, qrX, 268, { width: qrSize, height: qrSize });

    // Event code pill
    doc.fillColor('#7456F1').fontSize(14).font('Helvetica-Bold').text('EVENT ACCESS CODE', 50, 565, {
      align: 'center',
    });
    doc.fillColor('#111827').fontSize(30).font('Courier-Bold').text(options.eventCode, 50, 588, {
      align: 'center',
    });

    // Instructions
    doc
      .fillColor('#404758')
      .fontSize(12)
      .font('Helvetica')
      .text(
        'Scan the QR code or visit the link below, upload a quick selfie, and AI will instantly gather every photo of you.',
        75,
        645,
        { align: 'center', width: doc.page.width - 150 },
      );

    doc.fillColor('#7456F1').fontSize(11).text(options.portalUrl, 50, 700, { align: 'center' });

    doc.end();
  });
}

export async function generateInvoicePdf(invoice: {
  invoiceNumber: string;
  studioName: string;
  studioEmail: string;
  description: string;
  amountInr: number;
  status: string;
  date: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fillColor('#111827').fontSize(22).font('Helvetica-Bold').text('SmartStudio AI', 50, 50);
    doc.fillColor('#64748B').fontSize(11).font('Helvetica').text('Tax Invoice / Receipt', 50, 78);

    doc
      .fillColor('#111827')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(`Invoice #: ${invoice.invoiceNumber}`, 350, 50, { align: 'right' });
    doc
      .font('Helvetica')
      .fillColor('#64748B')
      .text(`Date: ${invoice.date}`, 350, 70, { align: 'right' });
    doc.text(`Status: ${invoice.status.toUpperCase()}`, 350, 88, { align: 'right' });

    doc.moveTo(50, 120).lineTo(545, 120).stroke('#E2E8F0');

    doc.fillColor('#111827').fontSize(12).font('Helvetica-Bold').text('Billed To:', 50, 145);
    doc.font('Helvetica').text(invoice.studioName, 50, 165);
    doc.fillColor('#64748B').text(invoice.studioEmail, 50, 182);

    doc.rect(50, 230, 495, 32).fill('#F8FAFC');
    doc.fillColor('#111827').font('Helvetica-Bold').text('Description', 65, 240);
    doc.text('Amount (INR)', 420, 240, { align: 'right', width: 110 });

    doc.font('Helvetica').fillColor('#111827').text(invoice.description, 65, 280, { width: 340 });
    doc.text(`INR ${invoice.amountInr.toFixed(2)}`, 420, 280, { align: 'right', width: 110 });

    doc.moveTo(50, 330).lineTo(545, 330).stroke('#E2E8F0');
    doc.font('Helvetica-Bold').fontSize(14).text(`Total Paid: INR ${invoice.amountInr.toFixed(2)}`, 50, 350, {
      align: 'right',
    });

    doc.end();
  });
}

export async function generateAlbumPdf(options: {
  studioName: string;
  eventTitle: string;
  albumTitle: string;
  photos: Array<{ name: string; buffer: Buffer }>;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Cover page
    doc.rect(0, 0, doc.page.width, doc.page.height).fill('#111827');
    doc.fillColor('#CABEFF').fontSize(13).font('Helvetica').text(options.studioName.toUpperCase(), 60, 180);
    doc.fillColor('#FFFFFF').fontSize(34).font('Helvetica-Bold').text(options.albumTitle, 60, 210);
    doc.fillColor('#94A3B8').fontSize(16).font('Helvetica').text(options.eventTitle, 60, 260);
    doc
      .fillColor('#7456F1')
      .fontSize(12)
      .text(`${options.photos.length} Curated Photographs`, 60, 305);

    for (const photo of options.photos) {
      doc.addPage();
      try {
        doc.image(photo.buffer, 40, 40, {
          fit: [doc.page.width - 80, doc.page.height - 100],
          align: 'center',
          valign: 'center',
        });
      } catch {
        doc.fillColor('#64748B').fontSize(14).text(`Unable to render ${photo.name}`, 60, 200);
      }
      doc
        .fillColor('#64748B')
        .fontSize(10)
        .text(`${options.albumTitle} • ${photo.name}`, 40, doc.page.height - 35);
    }

    doc.end();
  });
}
