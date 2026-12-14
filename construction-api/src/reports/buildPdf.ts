import PDFDocument from 'pdfkit';
import { loadReportData } from './loadReportData.js';
import { loadPhoto, loadLogo } from './photos.js';
import { displayName } from '../lib/names.js';

type Data = Awaited<ReturnType<typeof loadReportData>>;

const AMBER = '#FFB400';
const CHARCOAL = '#2B2B2B';
const GREY = '#6B6B6B';
const LIGHT = '#F5F5F2';
const GREEN = '#2E9E4F';
const RED = '#D32F2F';

const MARGIN = 48;

const money = (v: string, currency: string) =>
  `${currency} ${Number(v).toLocaleString('en-US', {
    maximumFractionDigits: 0,
  })}`;

const day = (d: Date | null) =>
  d
    ? d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '-';

export const buildPdf = async (data: Data): Promise<Buffer> => {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: 60, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: {
      Title: `Progress report: ${data.project.name}`,
      Author: data.company.name,
    },
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const finished = new Promise<Buffer>((resolve) =>
    doc.on('end', () => resolve(Buffer.concat(chunks)))
  );

  const width = doc.page.width - MARGIN * 2;
  const currency = data.company.currency;

  // Starts a new page when fewer than `need` points remain
  const ensure = (need: number) => {
    if (doc.y + need > doc.page.height - 70) doc.addPage();
  };

  const heading = (text: string) => {
    ensure(60);
    doc.moveDown(0.8);
    doc.fillColor(CHARCOAL).font('Helvetica-Bold').fontSize(14).text(text);
    doc
      .moveTo(MARGIN, doc.y + 2)
      .lineTo(MARGIN + width, doc.y + 2)
      .strokeColor(AMBER)
      .lineWidth(2)
      .stroke();
    doc.moveDown(0.6);
  };

  const label = (name: string, value: string) => {
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(GREY)
      .text(`${name}: `, { continued: true });
    doc.font('Helvetica').fillColor(CHARCOAL).text(value);
  };

  // ---------- Header ----------
  doc.rect(0, 0, doc.page.width, 90).fill(CHARCOAL);
  const logo = await loadLogo(data.company.logoUrl);
  let textX = MARGIN;
  if (logo) {
    doc.image(logo, MARGIN, 18, { fit: [120, 54] });
    textX = MARGIN + 135;
  }
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(18)
    .text(data.company.name, textX, 24, { width: width - (textX - MARGIN) });
  doc.fillColor(AMBER).fontSize(11).text('PROGRESS REPORT', textX, 50);
  doc.y = 110;

  doc
    .fillColor(CHARCOAL)
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(data.project.name, MARGIN, 110);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(GREY)
    .text(`Prepared on ${day(data.madeAt)}`);
  doc.moveDown(0.8);

  // ---------- Summary ----------
  heading('Project summary');
  label('Client', data.client.name);
  label('Type', data.project.type.toLowerCase());
  label('Phase', data.project.phase.toLowerCase());
  label('Start', day(data.project.startDate));
  label('Planned end', day(data.project.endDate));
  if (data.range.from || data.range.to) {
    label('Report period', `${day(data.range.from)} to ${day(data.range.to)}`);
  }
  if (data.isStaff) {
    label(
      'Site',
      `${data.project.siteLat.toFixed(5)}, ${data.project.siteLng.toFixed(5)}`
    );
  }
  doc.moveDown(0.6);

  // Progress bar
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(CHARCOAL)
    .text(`Overall progress: ${data.progress}%`);
  const barY = doc.y + 4;
  doc.roundedRect(MARGIN, barY, width, 12, 6).fill('#E4E4E0');
  if (data.progress > 0) {
    doc
      .roundedRect(MARGIN, barY, (width * data.progress) / 100, 12, 6)
      .fill(AMBER);
  }
  doc.y = barY + 22;

  // ---------- Stages and tasks ----------
  heading('Stages and tasks');
  if (data.stages.length === 0) {
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(GREY)
      .text('No stages have been added yet.');
  }
  for (const stage of data.stages) {
    ensure(70);
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor(CHARCOAL)
      .text(`${stage.position}. ${stage.name}`, { continued: true });
    const done = stage.tasks.filter((t) => t.status === 'DONE').length;
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(GREY)
      .text(
        `   ${stage.status.toLowerCase().replace('_', ' ')}, ${done} of ${stage.tasks.length} tasks done`
      );
    doc.moveDown(0.3);

    for (const t of stage.tasks) {
      ensure(20);
      const y = doc.y;
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(CHARCOAL)
        .text(t.title, MARGIN + 12, y, { width: 250 });
      doc
        .fillColor(GREY)
        .text(t.assignee ? displayName(t.assignee) : 'Unassigned', MARGIN + 270, y, {
          width: 100,
        });
      const colour =
        t.status === 'DONE' ? GREEN : t.status === 'DELAYED' ? RED : GREY;
      doc
        .fillColor(colour)
        .text(
          `${t.status.toLowerCase().replace('_', ' ')} ${t.progressPercent}%`,
          MARGIN + 375,
          y,
          { width: 110 }
        );
      doc.y = Math.max(doc.y, y + 14);
    }
    doc.moveDown(0.5);
  }

  // ---------- Budget, staff with money access only ----------
  if (data.budget) {
    heading('Budget');
    label('Total budget', money(data.budget.total, currency));
    label('Planned', money(data.budget.planned, currency));
    label('Spent', money(data.budget.spent, currency));
    label('Remaining', money(data.budget.remaining, currency));
    doc.moveDown(0.5);

    for (const l of data.budget.lines) {
      ensure(18);
      const y = doc.y;
      const over = Number(l.spent) > Number(l.planned);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(CHARCOAL)
        .text(l.category, MARGIN + 12, y, { width: 200 });
      doc
        .fillColor(GREY)
        .text(money(l.planned, currency), MARGIN + 220, y, { width: 120 });
      doc
        .fillColor(over ? RED : CHARCOAL)
        .text(money(l.spent, currency), MARGIN + 350, y, { width: 120 });
      doc.y = Math.max(doc.y, y + 14);
    }
  }

  // ---------- Approved reports with photos ----------
  heading(data.isStaff ? 'Site reports' : 'Progress updates');
  if (data.reports.length === 0) {
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(GREY)
      .text('No reports in this period.');
  }

  for (const r of data.reports) {
    ensure(120);
    doc.rect(MARGIN, doc.y, width, 1).fill('#E4E4E0');
    doc.moveDown(0.4);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(CHARCOAL)
      .text(`${day(r.capturedAt)}  ${r.task.title}`);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(GREY)
      .text(`By ${displayName(r.author)}`, { continued: data.isStaff });
    if (data.isStaff) {
      const verified = r.locationVerified;
      doc
        .fillColor(verified ? GREEN : RED)
        .text(verified ? '   Location verified' : '   Location NOT verified', {
          continued: !!r.reviewNote,
        });
      if (r.reviewNote)
        doc.fillColor(GREY).text(`   Note: ${r.reviewNote}`);
    }
    doc.moveDown(0.3);
    if (r.notes) {
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(CHARCOAL)
        .text(r.notes, { width });
      doc.moveDown(0.3);
    }

    // Photos in a row of up to two per line
    const photos = await Promise.all(r.media.map((m) => loadPhoto(m.fileKey)));
    const boxW = (width - 10) / 2;
    const boxH = 150;
    for (let i = 0; i < photos.length; i += 2) {
      ensure(boxH + 14);
      const y = doc.y;
      for (let j = 0; j < 2 && i + j < photos.length; j++) {
        const x = MARGIN + j * (boxW + 10);
        const photo = photos[i + j];
        if (photo) {
          doc.image(photo, x, y, {
            fit: [boxW, boxH],
            align: 'center',
            valign: 'center',
          });
        } else {
          doc.rect(x, y, boxW, boxH).fill(LIGHT);
          doc
            .fillColor(GREY)
            .fontSize(9)
            .text('Photo unavailable', x, y + boxH / 2, {
              width: boxW,
              align: 'center',
            });
        }
      }
      doc.y = y + boxH + 8;
    }
    doc.moveDown(0.4);
  }

  // ---------- Footer on every page ----------
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(GREY)
      .text(
        `${data.company.name}  |  ${data.project.name}  |  Page ${i + 1} of ${range.count}`,
        MARGIN,
        doc.page.height - 40,
        { width, align: 'center', lineBreak: false }
      );
  }

  doc.end();
  return finished;
};
