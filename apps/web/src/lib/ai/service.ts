import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser, getCurrentStaffUser } from '@/lib/cms/auth';
import { getAIProvider, ProviderUnavailableError } from './provider';
import type { AiJobType } from '@vartha/shared';
import type { Database } from '@vartha/shared';

export interface CreateAIJobInput {
  jobType: AiJobType;
  articleId?: string;
  submissionId?: string;
  sourceDocumentId?: string;
  idempotencyKey?: string;
  inputData: Record<string, any>;
  metadata?: Record<string, any>;
}

// Mapping of AI job types to required RBAC permissions
const JOB_PERMISSION_MAP: Record<string, string> = {
  headline: 'ai.generate_headline',
  summary: 'ai.generate_summary',
  translation: 'ai.translate',
  seo_metadata: 'ai.generate_seo',
  tags: 'ai.use',
  keywords: 'ai.use',
  document_facts: 'ai.document_analyze',
  ocr_text: 'ai.document_analyze',
  transcription: 'ai.transcribe',
  review_warnings: 'ai.review_article',
  duplicate_similarity: 'ai.detect_duplicates',
  structured_extraction: 'ai.document_analyze',
};

export class AIService {
  /**
   * Creates and executes an AI job within the controlled job lifecycle.
   */
  static async createAndRunJob(input: CreateAIJobInput) {
    const staff = await requireStaffUser();
    const requiredPermission = JOB_PERMISSION_MAP[input.jobType] || 'ai.use';

    if (!staff.permissions.has(requiredPermission) && !staff.permissions.has('ai.use')) {
      throw new Error(`Forbidden: User lacks ${requiredPermission} permission to execute ${input.jobType} job.`);
    }

    // Payload size guardrail (500KB max payload)
    const payloadStr = JSON.stringify(input.inputData);
    if (payloadStr.length > 500 * 1024) {
      throw new Error('Payload size exceeded: AI input data must not exceed 500KB.');
    }

    const supabase = await createClient();
    const admin = createAdminClient();

    // Idempotency check
    if (input.idempotencyKey) {
      const { data: existingJob } = await supabase
        .from('ai_jobs')
        .select('*, ai_outputs(*)')
        .eq('idempotency_key', input.idempotencyKey)
        .maybeSingle();

      if (existingJob) {
        return {
          job: existingJob,
          output: (existingJob as any).ai_outputs?.[0] || null,
          idempotentReplay: true,
        };
      }
    }

    const provider = getAIProvider();

    // 1. Create Job in QUEUED state
    const { data: job, error: jobErr } = await (supabase.from('ai_jobs') as any)
      .insert({
        requested_by: staff.user.id,
        article_id: input.articleId || null,
        submission_id: input.submissionId || null,
        source_document_id: input.sourceDocumentId || null,
        job_type: input.jobType,
        status: 'QUEUED',
        provider: provider.name,
        model: provider.model,
        input_reference: input.inputData,
        idempotency_key: input.idempotencyKey || null,
        metadata: input.metadata || {},
      })
      .select()
      .single();

    if (jobErr || !job) {
      throw new Error(`Failed to queue AI job: ${jobErr?.message}`);
    }

    // Log AI_JOB_CREATED
    await admin.rpc('log_audit_event', {
      p_event_type: 'AI_JOB_CREATED',
      p_entity_type: 'ai_jobs',
      p_entity_id: job.id,
      p_actor_id: staff.user.id,
      p_new_data: { job_type: input.jobType, provider: provider.name },
      p_metadata: { article_id: input.articleId },
    } as any);

    // 2. Transition to PROCESSING
    await (admin.from('ai_jobs') as any)
      .update({
        status: 'PROCESSING',
        started_at: new Date().toISOString(),
      })
      .eq('id', job.id);

    await admin.rpc('log_audit_event', {
      p_event_type: 'AI_JOB_STARTED',
      p_entity_type: 'ai_jobs',
      p_entity_id: job.id,
      p_actor_id: staff.user.id,
      p_metadata: { provider: provider.name },
    } as any);

    // 3. Execute via Provider Abstraction
    let outputResult: any = null;
    let confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN' = 'HIGH';

    try {
      if (!provider.isAvailable()) {
        throw new ProviderUnavailableError(
          `Provider '${provider.name}' is currently unavailable or unconfigured on the server.`
        );
      }

      switch (input.jobType) {
        case 'headline': {
          const res = await provider.generateHeadlines({
            title: input.inputData.title,
            content: input.inputData.content,
            locale: input.inputData.locale,
          });
          outputResult = { options: res.options };
          confidence = res.confidence;
          break;
        }

        case 'summary': {
          const res = await provider.generateSummary({
            title: input.inputData.title,
            content: input.inputData.content,
            locale: input.inputData.locale,
          });
          outputResult = res.summary;
          confidence = res.confidence;
          break;
        }

        case 'translation': {
          const res = await provider.translateContent({
            title: input.inputData.title,
            content: input.inputData.content,
            sourceLocale: input.inputData.sourceLocale || 'kn',
            targetLocale: input.inputData.targetLocale || 'en',
          });
          outputResult = res.translation;
          confidence = res.confidence;
          break;
        }

        case 'seo_metadata': {
          const res = await provider.generateSeo({
            title: input.inputData.title,
            content: input.inputData.content,
            categorySlug: input.inputData.categorySlug,
          });
          outputResult = res.seo;
          confidence = res.confidence;
          break;
        }

        case 'tags': {
          // Fetch existing categories from DB to ensure AI selects ONLY from approved categories
          const { data: categories } = await supabase
            .from('categories')
            .select('id, name_kn, name_en, slug')
            .eq('is_active', true);

          const res = await provider.suggestTags({
            title: input.inputData.title,
            content: input.inputData.content,
            availableCategories: categories || [],
          });
          outputResult = res;
          confidence = res.confidence;
          break;
        }

        case 'document_facts':
        case 'ocr_text': {
          const res = await provider.extractDocumentFacts({
            fileName: input.inputData.fileName || 'document.pdf',
            fileType: input.inputData.fileType || 'application/pdf',
            rawText: input.inputData.rawText,
            storagePath: input.inputData.storagePath,
          });
          outputResult = res;
          confidence = res.confidence;
          break;
        }

        case 'transcription': {
          const res = await provider.transcribeAudio({
            mimeType: input.inputData.mimeType || 'audio/m4a',
            preferredLanguage: input.inputData.preferredLanguage || 'kn',
          });
          outputResult = res;
          confidence = res.confidence;
          break;
        }

        case 'review_warnings': {
          const res = await provider.reviewArticleWarnings({
            title: input.inputData.title,
            content: input.inputData.content,
            source: input.inputData.source,
          });
          outputResult = res;
          break;
        }

        case 'duplicate_similarity': {
          // Fetch recent articles from DB for similarity search
          const { data: recentArticles } = await supabase
            .from('articles')
            .select('id, title, slug, published_at, content_plain')
            .order('created_at', { ascending: false })
            .limit(50);

          const res = await provider.detectDuplicates({
            title: input.inputData.title,
            content: input.inputData.content || '',
            articleIdToExclude: input.articleId,
            recentArticles: (recentArticles as any) || [],
          });
          outputResult = res.result;
          break;
        }

        default:
          throw new Error(`Unsupported AI job type: ${input.jobType}`);
      }

      // 4. Save Output with PENDING_REVIEW status (Separate from authoritative article tables)
      const { data: output, error: outErr } = await (admin.from('ai_outputs') as any)
        .insert({
          job_id: job.id,
          article_id: input.articleId || null,
          source_reference: {
            title: input.inputData.title,
            source_document_id: input.sourceDocumentId,
          },
          provider: provider.name,
          model: provider.model,
          output_type: input.jobType,
          structured_output: outputResult,
          confidence_metadata: {
            confidence,
            quality: confidence === 'HIGH' ? 'High quality deterministic extraction' : 'Standard quality',
          },
          review_status: 'PENDING_REVIEW',
        })
        .select()
        .single();

      if (outErr || !output) {
        throw new Error(`Failed to save AI output: ${outErr?.message}`);
      }

      // 5. Mark Job COMPLETED
      await (admin.from('ai_jobs') as any)
        .update({
          status: 'COMPLETED',
          completed_at: new Date().toISOString(),
          output_reference: { output_id: output.id },
        })
        .eq('id', job.id);

      // Log AI_JOB_COMPLETED
      await admin.rpc('log_audit_event', {
        p_event_type: 'AI_JOB_COMPLETED',
        p_entity_type: 'ai_jobs',
        p_entity_id: job.id,
        p_actor_id: staff.user.id,
        p_new_data: { output_id: output.id },
      } as any);

      return {
        job: { ...job, status: 'COMPLETED' },
        output,
        idempotentReplay: false,
      };
    } catch (err: any) {
      // Mark Job FAILED
      await (admin.from('ai_jobs') as any)
        .update({
          status: 'FAILED',
          error_message: err.message || 'Unknown AI execution error',
          completed_at: new Date().toISOString(),
        })
        .eq('id', job.id);

      await admin.rpc('log_audit_event', {
        p_event_type: 'AI_JOB_FAILED',
        p_entity_type: 'ai_jobs',
        p_entity_id: job.id,
        p_actor_id: staff.user.id,
        p_metadata: { error: err.message },
      } as any);

      throw err;
    }
  }

  /**
   * Human review transition (Accept, Reject, Partially Apply)
   */
  static async reviewOutput(outputId: string, action: 'ACCEPTED' | 'REJECTED' | 'PARTIALLY_APPLIED', reason?: string) {
    const staff = await requireStaffUser();
    const supabase = await createClient();
    const admin = createAdminClient();

    const { data: output, error } = await (supabase.from('ai_outputs') as any)
      .select('*, ai_jobs(*)')
      .eq('id', outputId)
      .single();

    if (error || !output) {
      throw new Error(`AI output not found: ${outputId}`);
    }

    const { data: updated, error: updateErr } = await (admin.from('ai_outputs') as any)
      .update({
        review_status: action,
        accepted_by: staff.user.id,
        accepted_at: new Date().toISOString(),
        rejection_reason: reason || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', outputId)
      .select()
      .single();

    if (updateErr) {
      throw new Error(`Failed to update review status: ${updateErr.message}`);
    }

    const eventType = action === 'REJECTED' ? 'AI_OUTPUT_REJECTED' : 'AI_OUTPUT_ACCEPTED';
    await admin.rpc('log_audit_event', {
      p_event_type: eventType,
      p_entity_type: 'ai_outputs',
      p_entity_id: outputId,
      p_actor_id: staff.user.id,
      p_new_data: { review_status: action, reason },
    } as any);

    return updated;
  }

  /**
   * Applies approved AI output fields to an article draft atomically.
   */
  static async applyToArticle(outputId: string, articleId: string, fieldsToApply: Record<string, any>) {
    const staff = await requireStaffUser();
    const supabase = await createClient();

    // Call atomic stored procedure apply_ai_output_to_article
    const { data, error } = await (supabase as any).rpc('apply_ai_output_to_article', {
      p_output_id: outputId,
      p_article_id: articleId,
      p_fields: fieldsToApply,
    });

    if (error) {
      throw new Error(`Failed to apply AI output to article: ${error.message}`);
    }

    return data;
  }
}
