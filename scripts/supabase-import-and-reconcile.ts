import crypto from 'node:crypto';
import { cleanCandidateRecords, loadRawBinhThanhSourceFromDisk } from '../server/data-import-pipeline';
import {
  checkDatabaseHealth,
  createServerAdminSupabaseClient,
  getSupabaseConnectionStatus,
} from '../server/supabase-adapter';

/**
 * GÓC ĂN NGON — Phase 5 Remote Supabase 127-Record Idempotent Import & Reconciliation CLI
 *
 * Usage:
 *   npx tsx scripts/supabase-import-and-reconcile.ts --dry-run
 *   npx tsx scripts/supabase-import-and-reconcile.ts --execute
 *
 * Security & Honesty Rules:
 * - Reads SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY strictly from process.env.
 * - Never prints secret values.
 * - Never auto-verifies or auto-publishes candidates.
 * - Always reconciles exact counts by category and status after execution.
 */

async function main() {
  const modeArg = process.argv.includes('--execute') ? 'execute' : 'dry-run';
  const status = getSupabaseConnectionStatus(process.env);

  if (!status.configured) {
    console.error(
      JSON.stringify(
        {
          status: 'REMOTE_SUPABASE_NOT_CONFIGURED',
          missingVars: status.missingVars,
          message:
            'Chưa cấu hình biến môi trường Supabase trong process.env. Hãy cấu hình SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY rồi chạy lại.',
        },
        null,
        2
      )
    );
    process.exitCode = 2;
    return;
  }

  const health = await checkDatabaseHealth(process.env, true);
  if (health.healthState !== 'state_d_supabase_ready') {
    console.error(
      JSON.stringify(
        {
          status: health.remoteConnectionReadiness,
          healthState: health.healthState,
          detail: health.detail,
        },
        null,
        2
      )
    );
    process.exitCode = 3;
    return;
  }

  const raw = loadRawBinhThanhSourceFromDisk(process.cwd());
  const cleaned = cleanCandidateRecords(raw, 'data/demo/binh_thanh_places.json');
  const adminClient = createServerAdminSupabaseClient(process.env);
  if (!adminClient) {
    console.error('Không khởi tạo được admin Supabase client.');
    process.exitCode = 4;
    return;
  }

  const { data: existingRows, error: existingErr } = await adminClient
    .from('candidate_vendors')
    .select('id, source_external_id, primary_category_id, candidate_status');

  if (existingErr) {
    console.error('Lỗi đọc bảng candidate_vendors trên Supabase:', existingErr.message);
    process.exitCode = 5;
    return;
  }

  const existingByExternalId = new Map(
    (existingRows ?? []).map((r) => [String(r.source_external_id), r])
  );
  const toInsert = cleaned.records.filter(
    (rec) => !existingByExternalId.has(rec.sourceExternalId)
  );
  const skippedCount = cleaned.records.length - toInsert.length;

  const batchCode = `${cleaned.batchCode}-${crypto.randomBytes(2).toString('hex')}`;
  let batchId: string | null = null;

  if (modeArg === 'execute') {
    const { data: batchData, error: batchErr } = await adminClient
      .from('data_import_batches')
      .insert({
        batch_code: batchCode,
        source_name: cleaned.sourceName,
        source_checksum: cleaned.sourceChecksum,
        dry_run: false,
        total_source_rows: cleaned.totalSourceRows,
        valid_rows: cleaned.validCount,
        needs_review_rows: cleaned.needsReviewCount,
        duplicate_flagged_rows: cleaned.duplicateFlaggedCount,
        rejected_rows: cleaned.rejectedCount,
        imported_rows: toInsert.length,
        status: 'completed',
        row_errors: cleaned.issues,
      })
      .select('id')
      .single();

    if (batchErr) {
      console.error('Lỗi ghi data_import_batches:', batchErr.message);
      process.exitCode = 6;
      return;
    }
    batchId = batchData?.id ?? null;

    if (toInsert.length > 0) {
      const payload = toInsert.map((rec) => ({
        source_external_id: rec.sourceExternalId,
        source_hash: rec.sourceHash,
        import_batch_id: batchId,
        raw_payload: rec.rawPayload,
        normalized_name: rec.normalizedName,
        normalized_slug: rec.normalizedSlug,
        primary_category_id: rec.primaryCategoryId,
        subcategory_ids: rec.subcategoryIds,
        must_try_dish: rec.mustTryDish,
        main_dishes: rec.mainDishes,
        raw_price_text: rec.rawPriceText,
        min_price_vnd: rec.minPriceVnd,
        max_price_vnd: rec.maxPriceVnd,
        price_unit_label: rec.priceUnitLabel,
        raw_address: rec.rawAddress,
        location_type: rec.locationType,
        renamed_street_aliases: rec.renamedStreetAliases,
        street_abbreviations: rec.streetAbbreviations,
        landmark_references: rec.landmarkReferences,
        parking_label: rec.parkingLabel,
        taste_label: rec.tasteLabel,
        zone_code: rec.zoneCode,
        missing_fields: rec.missingFields,
        candidate_status: rec.possibleDuplicateOfExternalId ? 'duplicate_review' : 'candidate',
      }));

      const { error: insertErr } = await adminClient.from('candidate_vendors').insert(payload);
      if (insertErr) {
        console.error('Lỗi import candidate_vendors lên Supabase:', insertErr.message);
        process.exitCode = 7;
        return;
      }
    }
  }

  // Final Live Reconciliation
  const { data: finalCandidates } = await adminClient
    .from('candidate_vendors')
    .select('source_external_id, primary_category_id, candidate_status');
  const { count: publishedCount } = await adminClient
    .from('vendors')
    .select('id', { head: true, count: 'exact' })
    .eq('status', 'published');
  const { count: verifiedGpsCount } = await adminClient
    .from('vendor_locations')
    .select('id', { head: true, count: 'exact' })
    .eq('precision_level', 'verified_point');

  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const row of finalCandidates ?? []) {
    const cat = String(row.primary_category_id ?? 'unknown');
    const st = String(row.candidate_status ?? 'unknown');
    byCategory[cat] = (byCategory[cat] ?? 0) + 1;
    byStatus[st] = (byStatus[st] ?? 0) + 1;
  }

  console.log(
    JSON.stringify(
      {
        mode: modeArg,
        batchCode,
        sourceRows: cleaned.totalSourceRows,
        plannedInserts: toInsert.length,
        skippedExisting: skippedCount,
        remoteCandidateTotal: (finalCandidates ?? []).length,
        remotePublishedCount: publishedCount ?? 0,
        remoteVerifiedGpsCount: verifiedGpsCount ?? 0,
        byCategory,
        byStatus,
        reconciledExact127: (finalCandidates ?? []).length === 127,
      },
      null,
      2
    )
  );
}

void main();
