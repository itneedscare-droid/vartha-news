import { NextResponse } from 'next/server';
import { AIService } from '@/lib/ai/service';
import { extractDocumentText } from '@/lib/ai/document-extractor';
import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from '@/lib/cms/auth';

export async function POST(req: Request) {
  try {
    const staff = await requireStaffUser();
    const body = await req.json();
    const { fileName, fileType, rawText, fileBase64, storagePath, mediaId, articleId } = body;

    let extractedPlainText = rawText || '';
    let extractedMetadata: Record<string, any> = {};
    let extractionWarnings: string | undefined;

    // If fileBase64 is provided (e.g. uploaded DOCX, DOC, TXT)
    if (fileBase64 && fileName) {
      const buffer = Buffer.from(fileBase64, 'base64');
      const extraction = await extractDocumentText(buffer, fileName, fileType);
      extractedPlainText = extraction.plainText;
      extractedMetadata = {
        headings: extraction.headings,
        tables: extraction.tables,
        metadata: extraction.metadata,
        format: extraction.format,
        wordCount: extraction.wordCount,
        status: extraction.status,
      };
      extractionWarnings = extraction.warning;
    }

    // Register document extraction record in ai_document_sources
    const supabase = await createClient();
    const { data: docSource, error: docErr } = await (supabase.from('ai_document_sources') as any)
      .insert({
        media_id: mediaId || null,
        article_id: articleId || null,
        file_type: fileType || (fileName?.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf'),
        ocr_status: 'completed',
        extracted_text: extractedPlainText,
        extracted_facts: extractedMetadata,
        source_traceability: {
          fileName,
          storagePath,
          uploadedBy: staff.user.id,
          warnings: extractionWarnings,
        },
        created_by: staff.user.id,
      })
      .select()
      .single();

    if (docErr) {
      console.warn('Failed to insert ai_document_sources record:', docErr.message);
    }

    // Trigger AI analysis job for extracted content
    const result = await AIService.createAndRunJob({
      jobType: 'document_facts',
      articleId,
      sourceDocumentId: mediaId,
      inputData: {
        fileName: fileName || 'document.pdf',
        fileType: fileType || 'application/pdf',
        rawText: extractedPlainText,
        storagePath,
        extractedMetadata,
      },
    });

    return NextResponse.json({
      ...result,
      documentSourceId: docSource?.id || null,
      extraction: {
        format: extractedMetadata.format,
        wordCount: extractedMetadata.wordCount,
        warning: extractionWarnings,
      },
    });
  } catch (error: any) {
    const status = error.name === 'OversizedDocumentError'
      ? 413
      : error.name === 'EmptyDocumentError' || error.name === 'MalformedDocumentError' || error.name === 'UnsupportedDocumentError'
      ? 400
      : error.message?.includes('Forbidden')
      ? 403
      : 500;

    return NextResponse.json({ error: error.message, errorName: error.name }, { status });
  }
}
