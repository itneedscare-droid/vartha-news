import React from 'react';

export interface WeatherWidgetProps {
  locale?: string;
}

export function WeatherWidget({ locale = 'kn' }: WeatherWidgetProps) {
  const isKn = locale === 'kn';

  const weatherReports = [
    {
      taluk: isKn ? 'ಮಡಿಕೇರಿ' : 'Madikeri',
      temp: '22°C',
      condition: isKn ? 'ಭಾಗಶಃ ಮೋಡ' : 'Partly Cloudy',
      conditionColor: '#5c5b59',
    },
    {
      taluk: isKn ? 'ವಿರಾಜಪೇಟೆ' : 'Virajpet',
      temp: '24°C',
      condition: isKn ? 'ಬಿಸಿಲು' : 'Sunny',
      conditionColor: '#94231d',
    },
    {
      taluk: isKn ? 'ಸೋಮವಾರಪೇಟೆ' : 'Somwarpet',
      temp: '21°C',
      condition: isKn ? 'ತಂಪು ಗಾಳಿ' : 'Breezy',
      conditionColor: '#1e3a8a',
    },
  ];

  return (
    <div className="bg-[#f5f3f1] p-3.5 sm:p-4 rounded-xs border border-[#e5e2df]">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#e5e2df]">
        <div className="flex items-center gap-1.5 text-[11px] text-[#1a1a1a] font-bold uppercase tracking-wider">
          <svg className="w-4 h-4 text-[#a1000c]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
          <span>{isKn ? 'ಕೊಡಗು ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ' : 'Kodagu Weather Forecast'}</span>
        </div>
        <span className="text-[11px] text-[#5c5b59]">{isKn ? 'ಇಂದಿನ ಸ್ಥಿತಿ' : 'Today'}</span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        {weatherReports.map((report) => (
          <div key={report.taluk} className="bg-white p-2 rounded-xs border border-[#e5e2df] shadow-2xs">
            <span className="text-[11px] text-[#5c5b59] block font-medium">
              {report.taluk}
            </span>
            <span className="font-serif text-[17px] font-bold text-[#1a1a1a] block leading-tight my-0.5">
              {report.temp}
            </span>
            <span
              style={{ color: report.conditionColor }}
              className="text-[11px] font-semibold block truncate"
            >
              {report.condition}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
