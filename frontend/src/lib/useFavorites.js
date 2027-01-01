// The artists someone has saved, for every page with a heart on it
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { miscAPI } from './api';
import { useAuth } from '../context/useAuth';
import { useAccess } from '../context/accessContextCore';

export function useFavorites() {
  const { user } = useAuth();
  const { requireAccess } = useAccess();
  const [favorites, setFavorites] = useState(new Set());
  const userId = user?.id;

  useEffect(() => {
    setFavorites(new Set());
    if (!userId) return undefined;
    let current = true;
    miscAPI.getFavorites().then(({ data }) => { if (current) setFavorites(new Set((data.favorites || []).map((f) => f.artistId))); }).catch(() => {});
    return () => { current = false; };
  }, [userId]);

  const toggleFavorite = async (artistId) => {
    const saved = favorites.has(artistId);
    // Taking an artist off the list never needs an approved ID
    if (!(saved && userId) && !requireAccess('save artists')) return;
    try {
      await (saved ? miscAPI.removeFavorite(artistId) : miscAPI.addFavorite(artistId));
      setFavorites((prev) => {
        const next = new Set(prev);
        if (saved) next.delete(artistId); else next.add(artistId);
        return next;
      });
      toast.success(saved ? 'Removed from your saved artists.' : 'Saved. You can find this artist in your account.');
    } catch (err) {
      if (err.response?.data?.code !== 'ID_VERIFICATION_REQUIRED') toast.error(err.response?.data?.error || 'Could not save this artist. Please try again.');
    }
  };

  return { favorites, toggleFavorite };
}
