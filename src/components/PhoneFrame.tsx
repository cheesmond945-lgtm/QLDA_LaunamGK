import React, { useEffect, useState } from 'react';

/**
 * On a desktop screen the customer app is shown inside a phone mock-up (390×844),
 * so it looks exactly like on a phone and can be captured for slides/reports.
 * On real phones (or with ?frame=0) it renders full-screen as usual.
 *
 * The screen has a CSS transform, which makes every `position: fixed` bar inside
 * (cart bar, tab bar, toasts) stick to the phone screen instead of the browser window.
 */
export default function PhoneFrame({ children }: { children: React.ReactNode }) {
  const query = '(min-width: 768px)';
  const disabled = typeof window !== 'undefined' && /[?&]frame=0\b/.test(window.location.search + window.location.hash);
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);

  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  if (!wide || disabled) return <>{children}</>;

  return (
    <div className="phone-stage">
      <div className="phone-device" id="phone-device">
        <div className="phone-screen">
          <div className="phone-status" aria-hidden>
            <span>10:10</span>
            <span className="phone-status-icons">
              <svg width="18" height="11" viewBox="0 0 18 11"><rect x="0" y="7" width="3" height="4" rx="1" /><rect x="5" y="5" width="3" height="6" rx="1" /><rect x="10" y="2.5" width="3" height="8.5" rx="1" /><rect x="15" y="0" width="3" height="11" rx="1" /></svg>
              <svg width="16" height="11" viewBox="0 0 16 11"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.2-1.3A10.3 10.3 0 0 0 8 .4 10.3 10.3 0 0 0 .8 3.3L2 4.6a8.5 8.5 0 0 1 6-2.4Zm0 3.5c1.3 0 2.5.5 3.5 1.3l1.2-1.3A6.8 6.8 0 0 0 8 3.9a6.8 6.8 0 0 0-4.7 1.8L4.5 7c1-.8 2.2-1.3 3.5-1.3Zm0 3.4c.5 0 1 .2 1.3.5L8 11 6.7 9.6c.3-.3.8-.5 1.3-.5Z" /></svg>
              <svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" opacity="0.4" /><rect x="2" y="2" width="17" height="8" rx="2" /><rect x="23.5" y="4" width="1.8" height="4" rx="0.9" opacity="0.4" /></svg>
            </span>
          </div>
          <div className="phone-island" aria-hidden />
          <div className="phone-viewport">
            <div className="phone-scroll hide-scrollbar" id="phone-scroll">{children}</div>
          </div>
          <div className="phone-home" aria-hidden />
        </div>
      </div>
    </div>
  );
}
