import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser } from '@/lib/cms/auth';
import { getAIImageProvider } from './image-provider';
import type { CreativeTextOverlay, AiCreative } from '@vartha/shared';

export interface GenerateCreativeInput {
  articleId?: string;
  creativeType?: string;
  sourceType?: string;
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: '16:9' | '1:1' | '4:5' | '9:16';
  variantCount?: number;
  textOverlay?: CreativeTextOverlay;
  style?: string;
  seed?: number;
  categorySlug?: string;
  skipIdempotency?: boolean;
}

// Stable sensitive category slugs (primary policy enforcement)
export const SENSITIVE_CATEGORY_SLUGS: Record<string, string> = {
  crime: '⚠️ Crime & Legal Notice: Real photographs or court records must be prioritized. AI assets must never misrepresent victims, suspects, or crime scenes.',
  accidents: '⚠️ Accident & Tragedy Notice: Depicting actual human victims or horrific crash scenes with AI is prohibited. Prioritize verified field media.',
  disasters: '⚠️ Natural Disaster Warning: Authentic field photojournalism is mandatory where available. AI creatives must be clearly labeled as conceptual.',
  politics: '⚠️ Political Creative Notice: Political figures and election coverage require factual labeling. Deepfakes or deceptive depictions are strictly barred.',
  elections: '⚠️ Election Integrity Notice: Depicting voting, candidates, or balloting requires factual photojournalism. Illustrative assets must be explicitly labeled.',
  health: '⚠️ Public Health Notice: Medical or health emergency reporting requires factual documentary media. AI assets must not present false medical treatments or distress.',
  conflict: '⚠️ Civil Conflict & Public Safety Warning: Real verified reporting must be used. Synthetic depiction of violence or civil unrest is strictly barred.',
};

// Supplemental multilingual keyword detection (Kannada and English)
export const SENSITIVE_KEYWORD_PATTERNS: Array<{ pattern: RegExp; warning: string }> = [
  { pattern: /(crime|ಅಪರಾಧ|ಕೊಲೆ|ದರೋಡೆ)/i, warning: SENSITIVE_CATEGORY_SLUGS.crime },
  { pattern: /(accident|ಅಪಘಾತ|ದುರ್ಘಟನೆ|ಸಾವು)/i, warning: SENSITIVE_CATEGORY_SLUGS.accidents },
  { pattern: /(disaster|ದುರಂತ|ನೆರೆ|ಪ್ರವಾಹ|ಭೂಕುಸಿತ)/i, warning: SENSITIVE_CATEGORY_SLUGS.disasters },
  { pattern: /(politics|ರಾಜಕೀಯ|ಸಚಿವ|ಶಾಸಕ|ಸರ್ಕಾರ)/i, warning: SENSITIVE_CATEGORY_SLUGS.politics },
  { pattern: /(election|ಚುನಾವಣೆ|ಮತದಾನ)/i, warning: SENSITIVE_CATEGORY_SLUGS.elections },
  { pattern: /(health|ಆರೋಗ್ಯ|ಆಸ್ಪತ್ರೆ|ಸಾಂಕ್ರಾಮಿಕ)/i, warning: SENSITIVE_CATEGORY_SLUGS.health },
  { pattern: /(conflict|ಹಿಂಸಾಚಾರ|ಗಲಭೆ|ಸಂಘರ್ಷ)/i, warning: SENSITIVE_CATEGORY_SLUGS.conflict },
];

export class CreativeService {
  /**
   * Generates a new creative bundle with 1-4 variants under strict editorial guardrails.
   */
  static async generateCreative(input: GenerateCreativeInput) {
    const staff = await requireStaffUser();

    // Check permissions
    if (
      !staff.permissions.has('ai.creative.generate') &&
      !staff.permissions.has('ai.creative.use') &&
      !staff.permissions.has('ai.use')
    ) {
      throw new Error('Forbidden: User lacks permission to generate AI visual creatives.');
    }

    const trimmedPrompt = (input.prompt || '').trim();
    if (!trimmedPrompt) {
      throw new Error('Creative generation prompt is required.');
    }

    const supabase = await createClient();
    const admin = createAdminClient();

    // 1. Rate Limiting: Max 10 creative jobs per staff user per hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recentCount, error: countErr } = await (admin.from('ai_creatives') as any)
      .select('id', { count: 'exact', head: true })
      .eq('created_by', staff.user.id)
      .gte('created_at', oneHourAgo);

    if (!countErr && typeof recentCount === 'number' && recentCount >= 10) {
      throw new Error(
        'Rate limit exceeded: You have reached the maximum limit of 10 AI creative generation requests per hour.'
      );
    }

    // 2. Sensitive category analysis: Category slug takes precedence, followed by multilingual keyword scan
    let sensitiveWarning: string | null = null;
    const catSlug = (input.categorySlug || '').toLowerCase().trim();
    const lowerPrompt = trimmedPrompt.toLowerCase();

    if (catSlug && SENSITIVE_CATEGORY_SLUGS[catSlug]) {
      sensitiveWarning = SENSITIVE_CATEGORY_SLUGS[catSlug];
    } else {
      for (const entry of SENSITIVE_KEYWORD_PATTERNS) {
        if (entry.pattern.test(lowerPrompt) || (catSlug && entry.pattern.test(catSlug))) {
          sensitiveWarning = entry.warning;
          break;
        }
      }
    }


    const creativeType = input.creativeType || 'ARTICLE_THUMBNAIL';
    const aspectRatio = input.aspectRatio || '16:9';
    const variantCount = Math.max(1, Math.min(4, input.variantCount || 1));

    // 3. Idempotency check: prevent rapid accidental duplicate generations within 2 minutes
    if (!input.skipIdempotency) {
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data: existingRecent } = await (admin.from('ai_creatives') as any)
        .select('*, ai_creative_variants(*)')
        .eq('created_by', staff.user.id)
        .eq('prompt', trimmedPrompt)
        .eq('creative_type', creativeType)
        .gte('created_at', twoMinutesAgo)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingRecent && existingRecent.ai_creative_variants?.length > 0) {
        return existingRecent;
      }
    }

    // 4. Resolve Image Provider
    const imageProvider = getAIImageProvider();

    // 5. Insert initial parent creative record
    const { data: creativeRecord, error: insertErr } = await (admin.from('ai_creatives') as any)
      .insert({
        creative_type: creativeType,
        source_type: input.sourceType || 'AI_GENERATED',
        article_id: input.articleId || null,
        prompt: trimmedPrompt,
        negative_prompt: input.negativePrompt || null,
        status: 'DRAFT',
        provider: imageProvider.name,
        model: imageProvider.model,
        created_by: staff.user.id,
        generation_metadata: {
          aspect_ratio: aspectRatio,
          text_overlay: input.textOverlay || null,
          style: input.style || null,
          category_slug: input.categorySlug || null,
          sensitive_warning: sensitiveWarning,
          variant_count: variantCount,
        },
      })
      .select()
      .single();

    if (insertErr || !creativeRecord) {
      throw new Error(`Failed to create creative record: ${insertErr?.message}`);
    }

    try {
      // 6. Generate Variants via Provider
      const result = await imageProvider.generateImages({
        prompt: trimmedPrompt,
        negativePrompt: input.negativePrompt,
        aspectRatio,
        style: input.style,
        variantCount,
        seed: input.seed,
        articleId: input.articleId,
        creativeType,
        sourceType: input.sourceType,
        categorySlug: input.categorySlug,
      });

      const variantsToInsert = [];

      // 7. Store generated variant assets in Supabase Storage bucket 'ai-creatives'
      for (const variant of result.variants) {
        const ext =
          variant.mimeType === 'image/svg+xml'
            ? 'svg'
            : variant.mimeType === 'image/jpeg'
            ? 'jpg'
            : 'png';
        const storagePath = `creatives/${creativeRecord.id}/variant_${variant.variantIndex}.${ext}`;

        const { error: uploadErr } = await admin.storage
          .from('ai-creatives')
          .upload(storagePath, variant.imageBuffer, {
            contentType: variant.mimeType,
            upsert: true,
          });

        if (uploadErr) {
          console.error(`Failed to upload variant ${variant.variantIndex} to storage:`, uploadErr);
        }

        // Get public URL or signed URL for preview
        const { data: urlData } = admin.storage.from('ai-creatives').getPublicUrl(storagePath);
        const imageUrl = urlData?.publicUrl || storagePath;

        variantsToInsert.push({
          creative_id: creativeRecord.id,
          variant_number: variant.variantIndex,
          storage_path: storagePath,
          width: variant.width,
          height: variant.height,
          mime_type: variant.mimeType,
          file_size: variant.imageBuffer.length,
          prompt: variant.promptUsed,
          generation_metadata: {
            public_url: imageUrl,
            negative_prompt: variant.negativePromptUsed || null,
            model_used: variant.modelUsed,
            seed: variant.seed || null,
          },
          is_selected: false,
        });
      }


      const { data: insertedVariants, error: variantsErr } = await (
        admin.from('ai_creative_variants') as any
      )
        .insert(variantsToInsert)
        .select();

      if (variantsErr) {
        throw new Error(`Failed to record creative variants: ${variantsErr.message}`);
      }

      // Mark creative status as generated
      await (admin.from('ai_creatives') as any)
        .update({
          status: 'GENERATED',
          model: result.modelUsed,
        })
        .eq('id', creativeRecord.id);

      // Audit Log
      await admin.rpc('log_audit_event', {
        p_event_type: 'AI_CREATIVE_GENERATED',
        p_entity_type: 'ai_creatives',
        p_entity_id: creativeRecord.id,
        p_actor_id: staff.user.id,
        p_metadata: {
          variant_count: variantsToInsert.length,
          aspect_ratio: aspectRatio,
          provider: imageProvider.name,
          model: result.modelUsed,
          sensitive_warning: sensitiveWarning,
        },
      } as any);

      return {
        ...creativeRecord,
        status: 'GENERATED',
        model: result.modelUsed,
        ai_creative_variants: insertedVariants,
      };
    } catch (err: any) {
      // Mark creative failed
      await (admin.from('ai_creatives') as any)
        .update({
          status: 'FAILED',
          rejection_reason: `Generation failed: ${err.message}`,
        })
        .eq('id', creativeRecord.id);

      throw err;
    }
  }

  /**
   * Selects a specific generated variant for the creative asset.
   */
  static async selectVariant(creativeId: string, variantId: string) {
    const staff = await requireStaffUser();
    const admin = createAdminClient();

    // Verify variant belongs to creative
    const { data: variant, error: varErr } = await (admin.from('ai_creative_variants') as any)
      .select('*')
      .eq('id', variantId)
      .eq('creative_id', creativeId)
      .single();

    if (varErr || !variant) {
      throw new Error(`Variant not found or does not belong to creative ${creativeId}`);
    }

    // Ownership check: reporter cannot modify other reporters' creatives
    if (staff.role === 'reporter') {
      const { data: creative } = await (admin.from('ai_creatives') as any)
        .select('created_by')
        .eq('id', creativeId)
        .single();
      if (creative && creative.created_by !== staff.user.id) {
        throw new Error('Forbidden: You cannot modify other reporters AI creatives');
      }
    }

    // Reset all variants to not selected
    await (admin.from('ai_creative_variants') as any)
      .update({ is_selected: false })
      .eq('creative_id', creativeId);

    // Set selected on target variant
    await (admin.from('ai_creative_variants') as any)
      .update({ is_selected: true })
      .eq('id', variantId);

    // Update parent creative — store selection in generation_metadata since
    // selected_variant_id/selected_at are not dedicated columns
    const { data: currentCreative } = await (admin.from('ai_creatives') as any)
      .select('generation_metadata')
      .eq('id', creativeId)
      .single();

    const updatedMetadata = {
      ...(currentCreative?.generation_metadata || {}),
      selected_variant_id: variantId,
      selected_at: new Date().toISOString(),
    };

    const { data: updatedCreative, error: updateErr } = await (admin.from('ai_creatives') as any)
      .update({
        generation_metadata: updatedMetadata,
        updated_at: new Date().toISOString(),
      })
      .eq('id', creativeId)
      .select('*, ai_creative_variants(*)')
      .single();

    if (updateErr) {
      throw new Error(`Failed to select variant: ${updateErr.message}`);
    }

    // Audit Log
    await admin.rpc('log_audit_event', {
      p_event_type: 'AI_CREATIVE_VARIANT_SELECTED',
      p_entity_type: 'ai_creatives',
      p_entity_id: creativeId,
      p_actor_id: staff.user.id,
      p_metadata: { selected_variant_id: variantId, variant_number: variant.variant_number },
    } as any);

    return updatedCreative;
  }

  /**
   * Editorial review: approves or rejects the creative asset.
   */
  static async reviewCreative(
    creativeId: string,
    action: 'approve' | 'reject',
    reviewNotes?: string
  ) {
    const staff = await requireStaffUser();

    if (action === 'approve') {
      if (!staff.permissions.has('ai.creative.approve') && staff.role !== 'chief_editor' && staff.role !== 'editor') {
        throw new Error('Forbidden: User lacks permission to approve AI visual creatives.');
      }
    } else {
      if (!staff.permissions.has('ai.creative.review') && !staff.permissions.has('ai.creative.approve')) {
        throw new Error('Forbidden: User lacks permission to review AI visual creatives.');
      }
    }

    const admin = createAdminClient();

    // Map to actual DB columns: approved_by/approved_at vs rejected_by/rejected_at/rejection_reason
    const newStatus = action === 'approve' ? 'APPROVED' : 'REJECTED';
    const reviewUpdate: Record<string, any> = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };

    if (action === 'approve') {
      reviewUpdate.approved_by = staff.user.id;
      reviewUpdate.approved_at = new Date().toISOString();
    } else {
      reviewUpdate.rejected_by = staff.user.id;
      reviewUpdate.rejected_at = new Date().toISOString();
      reviewUpdate.rejection_reason = reviewNotes || null;
    }

    const { data: updated, error: updateErr } = await (admin.from('ai_creatives') as any)
      .update(reviewUpdate)
      .eq('id', creativeId)
      .select('*, ai_creative_variants(*)')
      .single();

    if (updateErr) {
      throw new Error(`Failed to update creative review status: ${updateErr.message}`);
    }

    const eventType = action === 'approve' ? 'AI_CREATIVE_APPROVED' : 'AI_CREATIVE_REJECTED';
    await admin.rpc('log_audit_event', {
      p_event_type: eventType,
      p_entity_type: 'ai_creatives',
      p_entity_id: creativeId,
      p_actor_id: staff.user.id,
      p_new_data: { status: newStatus, review_notes: reviewNotes },
    } as any);

    return updated;
  }

  /**
   * Applies an approved/selected creative thumbnail to an article using the atomic stored procedure.
   * Stored procedure applies thumbnail, registers media entry, but STRICTLY PRESERVES article status.
   */
  static async attachThumbnailToArticle(
    creativeId: string,
    variantId: string,
    articleId: string
  ) {
    const staff = await requireStaffUser();
    const admin = createAdminClient();

    // Call stored procedure apply_ai_creative_to_article
    const { data, error } = await (admin as any).rpc('apply_ai_creative_to_article', {
      p_article_id: articleId,
      p_creative_id: creativeId,
      p_variant_id: variantId,
      p_user_id: staff.user.id,
    });

    if (error) {
      throw new Error(`Failed to attach creative thumbnail to article: ${error.message}`);
    }

    // Audit log
    await admin.rpc('log_audit_event', {
      p_event_type: 'AI_CREATIVE_ATTACHED_TO_ARTICLE',
      p_entity_type: 'articles',
      p_entity_id: articleId,
      p_actor_id: staff.user.id,
      p_metadata: {
        creative_id: creativeId,
        variant_id: variantId,
        media_id: data?.media_id,
        applied_url: data?.thumbnail_url,
      },
    } as any);

    return data;
  }

  /**
   * Updates non-destructive text overlay configuration for a creative.
   */
  static async updateTextOverlay(creativeId: string, overlay: CreativeTextOverlay) {
    const staff = await requireStaffUser();
    const admin = createAdminClient();

    // Ownership check: reporter cannot modify other reporters' creatives
    if (staff.role === 'reporter') {
      const { data: creative } = await (admin.from('ai_creatives') as any)
        .select('created_by')
        .eq('id', creativeId)
        .single();
      if (creative && creative.created_by !== staff.user.id) {
        throw new Error('Forbidden: You cannot modify other reporters AI creatives');
      }
    }
    // text_overlay is stored inside generation_metadata JSONB (no dedicated column)
    const { data: current } = await (admin.from('ai_creatives') as any)
      .select('generation_metadata')
      .eq('id', creativeId)
      .single();

    const mergedMetadata = {
      ...(current?.generation_metadata || {}),
      text_overlay: overlay,
    };

    const { data: updated, error } = await (admin.from('ai_creatives') as any)
      .update({
        generation_metadata: mergedMetadata,
        updated_at: new Date().toISOString(),
      })
      .eq('id', creativeId)
      .select('*, ai_creative_variants(*)')
      .single();

    if (error) {
      throw new Error(`Failed to update text overlay: ${error.message}`);
    }

    return updated;
  }

  /**
   * Retrieves a creative asset by ID including variants with strict authorization.
   */
  static async getCreativeById(creativeId: string) {
    const staff = await requireStaffUser();
    const admin = createAdminClient();
    const { data, error } = await (admin.from('ai_creatives') as any)
      .select('*, ai_creative_variants(*), creator:profiles!created_by(id, full_name, email)')
      .eq('id', creativeId)
      .single();

    if (error || !data) {
      return null;
    }

    // IDOR protection: reporter can only view own creative assets
    if (staff.role === 'reporter' && data.created_by !== staff.user.id) {
      throw new Error('Forbidden: You cannot access other reporters AI creatives');
    }

    return data;
  }

  /**
   * Lists creative assets with optional filters for article, status, or pagination.
   */
  static async listCreatives(options: {
    articleId?: string;
    creativeType?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }) {
    const staff = await requireStaffUser();
    const admin = createAdminClient();
    let query = (admin.from('ai_creatives') as any)
      .select('*, ai_creative_variants(*), creator:profiles!created_by(id, full_name, email)', {
        count: 'exact',
      })
      .order('created_at', { ascending: false });

    // IDOR protection: reporter can only view their own creatives
    if (staff.role === 'reporter') {
      query = query.eq('created_by', staff.user.id);
    }

    if (options.articleId) {
      query = query.eq('article_id', options.articleId);
    }
    if (options.creativeType) {
      query = query.eq('creative_type', options.creativeType);
    }
    if (options.status) {
      query = query.eq('status', options.status);
    }

    const limit = Math.min(Math.max(options.limit || 20, 1), 100);
    const offset = Math.max(options.offset || 0, 0);
    query = query.range(offset, offset + limit - 1);

    const { data, count, error } = await query;
    if (error) {
      throw new Error(`Failed to list creatives: ${error.message}`);
    }

    return { creatives: data || [], total: count || 0 };
  }

  /**
   * Deletes a creative asset and its stored variant files.
   */
  static async deleteCreative(creativeId: string) {
    const staff = await requireStaffUser();

    if (!staff.permissions.has('ai.creative.delete') && staff.role !== 'chief_editor') {
      throw new Error('Forbidden: User lacks permission to delete AI creatives.');
    }

    const admin = createAdminClient();

    // Ownership check: reporter cannot delete other reporters' creatives
    if (staff.role === 'reporter') {
      const { data: creative } = await (admin.from('ai_creatives') as any)
        .select('created_by')
        .eq('id', creativeId)
        .single();
      if (creative && creative.created_by !== staff.user.id) {
        throw new Error('Forbidden: You cannot delete other reporters AI creatives');
      }
    }

    // Fetch storage paths
    const { data: variants } = await (admin.from('ai_creative_variants') as any)
      .select('storage_path')
      .eq('creative_id', creativeId);

    if (variants && variants.length > 0) {
      const paths = variants.map((v: any) => v.storage_path).filter(Boolean);
      if (paths.length > 0) {
        await admin.storage.from('ai-creatives').remove(paths);
      }
    }

    const { error } = await (admin.from('ai_creatives') as any)
      .delete()
      .eq('id', creativeId);

    if (error) {
      throw new Error(`Failed to delete creative: ${error.message}`);
    }

    await admin.rpc('log_audit_event', {
      p_event_type: 'AI_CREATIVE_DELETED',
      p_entity_type: 'ai_creatives',
      p_entity_id: creativeId,
      p_actor_id: staff.user.id,
    } as any);

    return { success: true };
  }
}
