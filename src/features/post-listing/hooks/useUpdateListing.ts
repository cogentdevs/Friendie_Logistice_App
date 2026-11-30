import { validateListingImage } from '../services/listingImageSelection';
import {
  uploadEditedListingImage,
  listingImageAttempt,
  listingImageErrorMessage,
} from '../services/listingImageUploadService';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isHomeListingQuery } from '../../../services/api/publicHomeCache';
import Toast from 'react-native-toast-message';
import { useAuthStore } from '../../../store/authStore';
import { ApiError } from '../../../types/api';
import {
  editContext,
  updateListing,
  refreshEditListingImage,
} from '../services/updateListingService';
import { useEditListingDraft } from '../store/editListingDraftStore';
import { listingPinErrors } from '../services/listingPinPayload';
export function useUpdateListing(
  id: string | undefined,
  focused: boolean,
  onSaved: (id: number) => void,
) {
  const client = useQueryClient(),
    user = useAuthStore(state => state.user);
  const [imagePhase, setImagePhase] = useState<
    'uploading' | 'failed' | 'unknown' | 'uploaded'
  >();
  const [busy, setBusy] = useState(false),
    [held, setHeld] = useState(false),
    [errors, setErrors] = useState<Record<string, string[]>>({});
  const flight = useRef(false),
    controller = useRef<AbortController | null>(null);
  useEffect(() => {
    setBusy(false);
    setHeld(false);
    setImagePhase(
      id && listingImageAttempt(Number(id))?.state === 'unknown'
        ? 'unknown'
        : undefined,
    );
    setErrors({});
    return () => controller.current?.abort();
  }, [id, user, focused]);
  const submit = async () => {
    if (
      !id ||
      !focused ||
      listingImageAttempt(Number(id))?.state === 'unknown' ||
      flight.current ||
      !user ||
      useEditListingDraft.getState().listingId !== id
    )
      return;
    const context = editContext(id);
    if (!context || context.user !== user) return;
    flight.current = true;
    setBusy(true);
    setErrors({});
    const abort = new AbortController();
    controller.current = abort;
    const current = () =>
      useAuthStore.getState().user === user &&
      useAuthStore.getState().status === 'authenticated';
    const visible = () =>
      current() &&
      !abort.signal.aborted &&
      useEditListingDraft.getState().listingId === id;
    const snapshot = useEditListingDraft.getState().values;
    try {
      if (snapshot.image) await validateListingImage(snapshot.image);
      let row = await updateListing(context, snapshot, abort.signal);
      let unchanged = useEditListingDraft.getState().values === snapshot;
      if (snapshot.image && current()) {
        setImagePhase('uploading');
        try {
          const imageUrl = await uploadEditedListingImage(
            context.original.id,
            snapshot.image,
            abort.signal,
          );
          if (!current()) return;
          row = { ...(row ?? context.original), image_url: imageUrl };
          refreshEditListingImage(id, imageUrl);
          setImagePhase('uploaded');
          const latest = useEditListingDraft.getState().values;
          unchanged = latest === snapshot;
          if (latest.image === snapshot.image)
            useEditListingDraft
              .getState()
              .update({ ...latest, image: undefined });
        } catch (imageError) {
          if (!current()) return;
          if (row) {
            context.original = row;
            context.initial = { ...snapshot, image: undefined };
            context.state = 'ready';
          }
          context.draft = useEditListingDraft.getState().values;
          const uncertain =
            listingImageAttempt(context.original.id)?.state === 'unknown';
          setImagePhase(uncertain ? 'unknown' : 'failed');
          setHeld(uncertain);
          await client.cancelQueries({
            predicate: query =>
              query.queryKey[0] === 'listings' ||
              isHomeListingQuery(query, user.id) ||
              (query.queryKey[0] === 'myListings.read' &&
                query.queryKey[1] === 'user:' + user.id) ||
              (query.queryKey[0] === 'ownListingDetails' &&
                query.queryKey[1] === user.id &&
                String(query.queryKey[2]) === id),
          });
          if (!visible()) return;
          await client.invalidateQueries({
            predicate: query =>
              query.queryKey[0] === 'listings' ||
              isHomeListingQuery(query, user.id) ||
              (query.queryKey[0] === 'myListings.read' &&
                query.queryKey[1] === 'user:' + user.id) ||
              (query.queryKey[0] === 'ownListingDetails' &&
                query.queryKey[1] === user.id &&
                String(query.queryKey[2]) === id),
          });
          if (visible())
            Toast.show({
              type: uncertain ? 'warning' : 'error',
              text1: uncertain
                ? 'Image upload status uncertain'
                : 'Image not uploaded',
              text2: uncertain
                ? 'Your selected image is preserved. Do not retry until the saved image is checked.'
                : listingImageErrorMessage(imageError),
            });
          return;
        }
      }
      if (!current()) return;
      if (!row) {
        if (visible())
          Toast.show({ type: 'info', text1: 'No changes to save.' });
        return;
      }
      // Cancel older readers before invalidating; never overwrite a server DTO
      // with form values or collapse infinite-query pages/filters.
      const predicate = (query: { queryKey: readonly unknown[] }) => {
        const key = query.queryKey;
        return (
          (key[0] === 'profileDashboard' &&
            key[1] === 'user:' + user.id &&
            row.status !== context.original.status) ||
          (key[0] === 'myListings.read' && key[1] === 'user:' + user.id) ||
          (key[0] === 'ownListingDetails' &&
            key[1] === user.id &&
            key[2] === id) ||
          (((key[0] === 'listingDetails' && key[1] === id) ||
            key[0] === 'listings' ||
            isHomeListingQuery(query, user.id)) &&
            !key.includes('demo'))
        );
      };
      await client.cancelQueries({ predicate });
      if (!current()) return;
      await client.invalidateQueries({ predicate });
      if (!visible()) return;
      Toast.show({ type: 'success', text1: 'Listing updated successfully.' });
      if (unchanged) {
        context.draft = undefined;
        useEditListingDraft.getState().keep();
        onSaved(row.id);
      } else {
        context.original = row;
        context.initial = snapshot;
        context.draft = useEditListingDraft.getState().values;
        context.state = 'ready';
      }
    } catch (error) {
      if (!visible()) return;
      const uncertain = context.state === 'unknown';
      if (
        context.state === 'confirmed' ||
        (snapshot.image &&
          listingImageAttempt(Number(id))?.state === 'uploaded')
      ) {
        setHeld(true);
        Toast.show({
          type: 'warning',
          text1: 'Listing saved.',
          text2: 'Please reopen My Listings to refresh the saved details.',
        });
        return;
      }
      setHeld(uncertain);
      if (error instanceof ApiError && error.fields)
        setErrors(listingPinErrors(error.fields));
      Toast.show({
        type: uncertain ? 'warning' : 'error',
        text1: uncertain
          ? 'Update status could not be confirmed.'
          : 'Unable to update listing.',
        text2: uncertain
          ? 'Your edits are saved. Check My Listings before another update. No automatic retry was made.'
          : error instanceof ApiError && error.status === 422
          ? 'Please correct the highlighted fields.'
          : 'Your edits are saved. Please check your connection and account access.',
      });
    } finally {
      flight.current = false;
      if (visible()) setBusy(false);
    }
  };
  return {
    busy,
    imagePhase,
    held:
      held ||
      (!!id && listingImageAttempt(Number(id))?.state === 'unknown') ||
      (!!id &&
        ['pending', 'unknown', 'confirmed'].includes(
          editContext(id)?.state ?? '',
        )),
    errors,
    submit,
  };
}
