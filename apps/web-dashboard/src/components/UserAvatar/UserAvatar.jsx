import { useState } from 'react';
import './UserAvatar.css';

function AvatarContent({ src, initial, onError }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    <img className="user-avatar__image" src={src} alt="" onError={() => {
      setFailed(true);
      onError?.();
    }} />
  ) : initial;
}

export default function UserAvatar({ className, initial, src, onError }) {
  return (
    <span className={className} aria-hidden="true">
      <AvatarContent key={src || 'initial'} src={src} initial={initial} onError={onError} />
    </span>
  );
}
