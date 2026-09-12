import React from 'react';

export interface CitizenJournalismCTAProps {
  locale?: string;
}

export function CitizenJournalismCTA({ locale = 'kn' }: CitizenJournalismCTAProps) {
  const isKn = locale === 'kn';

  return (
    <section className="w-full pb-8 sm:pb-12" aria-label="Citizen Journalism">
      <div className="w-full bg-white border-l-4 border-[#a1000c] p-5 sm:p-8 rounded-xs shadow-xs border border-[#e5e2df] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start gap-4 max-w-3xl">
          <div className="w-12 h-12 rounded-full bg-[#a1000c]/10 flex items-center justify-center text-[#a1000c] shrink-0 mt-1">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase text-[#a1000c] tracking-widest font-sans">
                {isKn ? 'ನಾಗರಿಕ ಪತ್ರಿಕೋದ್ಯಮ • CITIZEN INVESTIGATION' : 'CITIZEN JOURNALISM • INVESTIGATION'}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#c81e1e] animate-pulse" />
            </div>
            <h2 className="font-serif-kn text-[20px] sm:text-[22px] font-bold text-[#1a1a1a] pt-1 leading-snug">
              {isKn
                ? 'ನಿಮ್ಮ ಊರಿನಲ್ಲಿ ಸಮಸ್ಯೆಯಿದೆಯೇ ಅಥವಾ ವಿಶೇಷ ಸುದ್ದಿಯಿದೆಯೇ?'
                : 'Have a news tip, local issue, or investigation from your area?'}
            </h2>
            <p className="text-[13px] sm:text-[14px] leading-relaxed text-[#5c5b59] pt-1 font-serif-kn">
              {isKn
                ? 'ವಾರ್ತಾ ತನಿಖಾ ತಂಡಕ್ಕೆ ಮಾಹಿತಿ, ಫೋಟೋ ಅಥವಾ ವೀಡಿಯೋಗಳನ್ನು ನೇರವಾಗಿ ಕಳುಹಿಸಿ. ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಗುರುತನ್ನು ಸಂಪೂರ್ಣವಾಗಿ ಗೌಪ್ಯವಾಗಿಡಲಾಗುವುದು. ಸತ್ಯನಿಷ್ಠ ಪತ್ರಿಕೋದ್ಯಮಕ್ಕೆ ನಿಮ್ಮ ಸಹಭಾಗಿತ್ವವೇ ಶಕ್ತಿ.'
                : 'Send information, photos, or videos directly to the Vartha investigation desk. Your identity will remain strictly confidential. Your active participation powers verified journalism.'}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <a
            href="https://wa.me/918272200000"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3.5 bg-[#a1000c] text-white text-[11px] font-bold uppercase tracking-wider rounded-xs hover:bg-[#c81e1e] active:scale-[0.98] transition-all shadow-xs group"
          >
            <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
            <span>{isKn ? 'ಸುದ್ದಿ ಕಳುಹಿಸಿ (WhatsApp / ವೆಬ್)' : 'Send News (WhatsApp / Web)'}</span>
          </a>
          <a
            href="tel:08272228899"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 bg-[#f5f3f1] text-[#1a1a1a] text-[11px] font-bold uppercase tracking-wider rounded-xs hover:bg-[#ebe8e5] transition-colors border border-[#e5e2df]"
          >
            <svg className="w-4 h-4 text-[#a1000c]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            <span>{isKn ? 'ನ್ಯೂಸ್‌ರೂಮ್ ಸಹಾಯವಾಣಿ' : 'Newsroom Helpline'}</span>
          </a>
        </div>
      </div>
    </section>
  );
}
