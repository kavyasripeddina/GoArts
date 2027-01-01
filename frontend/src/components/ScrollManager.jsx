// GoArts AI - Opens each new page at its top, and jumps to the section named in a link
import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

export default function ScrollManager() {
  const { pathname, hash } = useLocation();
  const type = useNavigationType();
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    else if (type !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash, type]);
  return null;
}
