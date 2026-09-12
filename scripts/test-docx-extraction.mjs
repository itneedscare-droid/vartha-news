/**
 * Deterministic Test Suite for Native DOCX and Document Extraction
 * Tests:
 * 1. Valid DOCX extraction (paragraphs, headings, tables, metadata)
 * 2. Malformed DOCX (corrupt ZIP / truncated payload)
 * 3. Empty document (0-byte buffer & empty XML body)
 * 4. Oversized document (> 25MB guardrail)
 * 5. Unsupported binary document (non-office binary)
 * 6. Legacy binary .DOC (OLE2 header detection & honest status reporting)
 * 7. Plain text (.txt) extraction
 */

import * as zlib from 'node:zlib';
import {
  extractDocumentText,
  OversizedDocumentError,
  EmptyDocumentError,
  MalformedDocumentError,
  UnsupportedDocumentError,
} from '../apps/web/src/lib/ai/document-extractor.ts';

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    passCount++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

/**
 * Creates a valid DOCX buffer in-memory using standard ZIP headers and deflated XML.
 */
function createValidDocxBuffer({ title, author, heading, paragraph, tableRows }) {
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${heading !== '' ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${heading ?? 'ಅಧಿಕೃತ ಆದೇಶ'}</w:t></w:r></w:p>` : ''}
    ${paragraph !== '' ? `<w:p><w:r><w:t>${paragraph ?? 'ಕೊಡಗು ಜಿಲ್ಲಾ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಮಳೆ ಮುನ್ಸೂಚನೆ ಇರುವುದರಿಂದ ಶಾಲಾ ಕಾಲೇಜುಗಳಿಗೆ ರಜೆ ಘೋಷಿಸಲಾಗಿದೆ.'}</w:t></w:r></w:p>` : ''}
    <w:tbl>
      ${(tableRows || [
        ['ತಾಲೂಕು', 'ಸ್ಥಿತಿ'],
        ['ಮಡಿಕೇರಿ', 'ರೆಡ್ ಅಲರ್ಟ್'],
        ['ವಿರಾಜಪೇಟೆ', 'ಆರೆಂಜ್ ಅಲರ್ಟ್'],
      ])
        .map(
          (row) => `
        <w:tr>
          ${row.map((cell) => `<w:tc><w:p><w:r><w:t>${cell}</w:t></w:r></w:p></w:tc>`).join('')}
        </w:tr>`
        )
        .join('')}
    </w:tbl>
  </w:body>
</w:document>`;

  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/">
  <dc:title>${title || 'ಜಿಲ್ಲಾಧಿಕಾರಿಗಳ ಕಚೇರಿ ಪ್ರಕಟಣೆ'}</dc:title>
  <dc:creator>${author || 'ಜಿಲ್ಲಾ ವಾರ್ತಾಧಿಕಾರಿ'}</dc:creator>
  <dcterms:created>2026-09-10T10:00:00Z</dcterms:created>
</cp:coreProperties>`;

  const files = [
    { name: 'word/document.xml', data: Buffer.from(docXml, 'utf8') },
    { name: 'docProps/core.xml', data: Buffer.from(coreXml, 'utf8') },
  ];

  const zipChunks = [];
  for (const file of files) {
    const compressed = zlib.deflateRawSync(file.data);
    const header = Buffer.alloc(30 + file.name.length);
    header.writeUInt32LE(0x04034b50, 0); // PK\x03\x04
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0, 6);
    header.writeUInt16LE(8, 8); // deflate
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(0, 12);
    header.writeUInt32LE(0, 14); // crc
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(file.data.length, 22);
    header.writeUInt16LE(file.name.length, 26);
    header.writeUInt16LE(0, 28);
    header.write(file.name, 30, 'utf8');

    zipChunks.push(header);
    zipChunks.push(compressed);
  }

  return Buffer.concat(zipChunks);
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING DOC/DOCX NATIVE EXTRACTION TEST SUITE');
  console.log('======================================================\n');

  // Test 1: Valid DOCX Extraction
  console.log('📄 Test 1: Valid DOCX Native Extraction');
  try {
    const docxBuf = createValidDocxBuffer({
      title: 'ಕೊಡಗು ಪ್ರಕಟಣೆ',
      author: 'ಜಿಲ್ಲಾಧಿಕಾರಿ',
      heading: 'ಅತಿವೃಷ್ಟಿ ಮುನ್ನೆಚ್ಚರಿಕೆ',
      paragraph: 'ಜಿಲ್ಲೆಯ ಎಲ್ಲಾ ತಾಲೂಕುಗಳಲ್ಲಿ ತುರ್ತು ಕಾರ್ಯಾಚರಣೆ ಕೇಂದ್ರ ತೆರೆಯಲಾಗಿದೆ.',
    });

    const result = await extractDocumentText(docxBuf, 'kodagu-notice.docx');
    assert(result.format === 'docx', 'Format identified as docx');
    assert(result.status === 'IMPLEMENTED', 'Status is IMPLEMENTED');
    assert(result.headings.includes('ಅತಿವೃಷ್ಟಿ ಮುನ್ನೆಚ್ಚರಿಕೆ'), 'Heading extracted accurately');
    assert(
      result.paragraphs.some((p) => p.includes('ತುರ್ತು ಕಾರ್ಯಾಚರಣೆ')),
      'Paragraph text extracted'
    );
    assert(result.tables.length === 1, 'Table structure extracted');
    assert(result.tables[0][0][0] === 'ತಾಲೂಕು', 'Table header cell extracted');
    assert(result.tables[0][1][0] === 'ಮಡಿಕೇರಿ', 'Table data cell extracted');
    assert(result.metadata.title === 'ಕೊಡಗು ಪ್ರಕಟಣೆ', 'Metadata title extracted');
    assert(result.metadata.creator === 'ಜಿಲ್ಲಾಧಿಕಾರಿ', 'Metadata creator extracted');
    assert(result.wordCount > 0, `Word count calculated: ${result.wordCount}`);
  } catch (err) {
    assert(false, `Valid DOCX extraction threw error: ${err.message}`);
  }

  // Test 2: Malformed DOCX
  console.log('\n⚠️ Test 2: Malformed DOCX Handling');
  try {
    const corruptZip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x08, 0x00, 0xff, 0xff, 0xff]);
    await extractDocumentText(corruptZip, 'corrupt.docx');
    assert(false, 'Should throw MalformedDocumentError on corrupted zip');
  } catch (err) {
    assert(err instanceof MalformedDocumentError, 'Correctly threw MalformedDocumentError');
  }

  // Test 3: Empty Document (0-byte buffer and empty body)
  console.log('\n📭 Test 3: Empty Document Handling');
  try {
    await extractDocumentText(Buffer.alloc(0), 'empty.docx');
    assert(false, 'Should throw EmptyDocumentError on 0-byte buffer');
  } catch (err) {
    assert(err instanceof EmptyDocumentError, 'Correctly threw EmptyDocumentError on 0-byte buffer');
  }

  try {
    // DOCX with empty body
    const emptyDocx = createValidDocxBuffer({ heading: '', paragraph: '', tableRows: [] });
    await extractDocumentText(emptyDocx, 'empty-body.docx');
    assert(false, 'Should throw EmptyDocumentError on empty document body');
  } catch (err) {
    assert(err instanceof EmptyDocumentError, 'Correctly threw EmptyDocumentError on empty XML body');
  }

  // Test 4: Oversized Document (> 25MB)
  console.log('\n📦 Test 4: Oversized Document Guardrail');
  try {
    const oversizedBuf = Buffer.alloc(26 * 1024 * 1024); // 26 MB
    await extractDocumentText(oversizedBuf, 'huge-document.docx');
    assert(false, 'Should throw OversizedDocumentError on > 25MB file');
  } catch (err) {
    assert(err instanceof OversizedDocumentError, 'Correctly threw OversizedDocumentError on 26MB file');
  }

  // Test 5: Unsupported Binary Document
  console.log('\n🛑 Test 5: Unsupported Binary Format Handling');
  try {
    // Arbitrary binary data (e.g. ELF executable / random bytes)
    const randomBinary = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x12, 0x34]);
    await extractDocumentText(randomBinary, 'unknown-program.bin');
    assert(false, 'Should throw UnsupportedDocumentError on unknown binary');
  } catch (err) {
    assert(err instanceof UnsupportedDocumentError, 'Correctly threw UnsupportedDocumentError on random binary');
  }

  // Test 6: Legacy Binary .DOC Handling
  console.log('\n📜 Test 6: Legacy Binary .DOC Handling (OLE2)');
  try {
    // OLE2 Compound Document header: D0 CF 11 E0 A1 B1 1A E1
    const ole2Header = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const mockContent = Buffer.from('Official Government Circular Text Content in Kannada or English');
    const legacyDocBuf = Buffer.concat([ole2Header, mockContent]);

    const result = await extractDocumentText(legacyDocBuf, 'circular-1999.doc');
    assert(result.format === 'doc', 'Format identified as legacy doc');
    assert(result.isLegacyBinaryDoc === true, 'isLegacyBinaryDoc is true');
    assert(
      result.status === 'CODE VERIFIED / LIVE TEST BLOCKED',
      'Legacy DOC status honestly reported as CODE VERIFIED / LIVE TEST BLOCKED'
    );
    assert(Boolean(result.warning), `Advisory warning provided: ${result.warning}`);
  } catch (err) {
    assert(false, `Legacy DOC threw unexpected error: ${err.message}`);
  }

  // Test 7: Plain Text Extraction
  console.log('\n📝 Test 7: Plain Text (.txt) Extraction');
  try {
    const txtBuf = Buffer.from('ಕೊಡಗು ಸುದ್ದಿ ವರದಿ.\n\nಇದು ಎರಡನೇ ಪ್ಯಾರಾಗ್ರಾಫ್.', 'utf8');
    const result = await extractDocumentText(txtBuf, 'report.txt');
    assert(result.format === 'txt', 'Format identified as txt');
    assert(result.status === 'IMPLEMENTED', 'Status is IMPLEMENTED');
    assert(result.paragraphs.length === 2, 'Two paragraphs extracted');
  } catch (err) {
    assert(false, `Plain text threw unexpected error: ${err.message}`);
  }

  // Summary
  console.log('\n======================================================');
  console.log(`📊 DOC/DOCX TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('======================================================\n');

  if (failCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
