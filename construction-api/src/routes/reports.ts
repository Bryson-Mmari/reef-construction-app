import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { buildContext } from '../context.js';
import { loadReportData } from '../reports/loadReportData.js';
import { buildPdf } from '../reports/buildPdf.js';

export const reportRoutes = Router();

// Building a PDF is heavy, so each address gets only a few per minute
reportRoutes.use(
  rateLimit({
    windowMs: 60_000,
    limit: 6,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
  })
);

reportRoutes.get('/project/:id/pdf', async (req, res) => {
  try {
    const ctx = await buildContext({ req, res });
    if (!ctx.user) return res.status(401).json({ error: 'Please log in' });

    const parse = (v: unknown) => {
      if (!v) return undefined;
      const d = new Date(String(v));
      return Number.isNaN(d.getTime()) ? undefined : d;
    };
    const from = parse(req.query.from);
    const to = parse(req.query.to);
    if (from && to && from > to) {
      return res
        .status(400)
        .json({ error: 'The start date is after the end date' });
    }

    const data = await loadReportData(ctx, req.params.id, { from, to });
    const pdf = await buildPdf(data);

    const safeName = data.project.name
      .replace(/[^a-z0-9]+/gi, '-')
      .slice(0, 50);
    const stamp = data.madeAt.toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', pdf.length);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="progress-${safeName}-${stamp}.pdf"`
    );
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(pdf);
  } catch (err: any) {
    if (err?.extensions?.code === 'NOT_FOUND') {
      return res.status(404).json({ error: 'Project not found' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Could not create the report' });
  }
});
