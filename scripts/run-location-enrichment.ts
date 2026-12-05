import fs from 'node:fs';
import path from 'node:path';
import { LocalPhase5Database } from '../server/db-store';

/**
 * Idempotent CLI script to run Real-World Location Enrichment (V4.0 / D38)
 * across all 127 Bình Thạnh Candidate DB records in SQLite using local
 * OpenStreetMap ODbL 1.0 extracts, and export an auditable JSON report.
 */
function main() {
  const dryRun = process.argv.includes('--dry-run');
  const overwriteManual = process.argv.includes('--overwrite-manual');

  const store = new LocalPhase5Database();
  try {
    store.ensureCandidatesSeededFromDisk(process.cwd());
    const result = store.runLocationEnrichmentBatch({
      rootDir: process.cwd(),
      dryRun,
      preserveManualEdits: !overwriteManual,
      actorId: null,
      actorEmail: 'cli-enrichment@internal',
      actorRole: 'owner',
    });

    const full = store.listAdminLocationEnrichments();
    const outPath = path.resolve(
      process.cwd(),
      'data',
      '.local_backend',
      'location_enrichment_audit_snapshot.json'
    );
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          dryRun,
          sourceFilesLoaded: result.sourceFilesLoaded,
          summary: full.summary,
          items: full.items,
        },
        null,
        2
      ),
      'utf8'
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          dryRun,
          upsertedRows: result.upsertedRows,
          preservedManualRows: result.preservedManualRows,
          sourceFilesLoaded: result.sourceFilesLoaded,
          summary: full.summary,
          snapshotPath: outPath,
        },
        null,
        2
      )
    );
  } finally {
    store.close();
  }
}

main();
