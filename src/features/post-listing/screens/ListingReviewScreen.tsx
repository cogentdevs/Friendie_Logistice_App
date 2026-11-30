import { useEditListingDraft } from '../store/editListingDraftStore';
import { useUpdateListing } from '../hooks/useUpdateListing';
import React from 'react';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PostStackParamList } from '../../../navigation/navigationTypes';
import { SafeScreen } from '../../../components/layout/SafeScreen';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { AppText } from '../../../components/ui/AppText';
import { AppButton } from '../../../components/ui/AppButton';
import { colors } from '../../../theme';
import { useListingDraft } from '../store/listingDraftStore';
import {
  listingDraftSchema,
  listingLocationLabel,
} from '../types/listingDraft';
import { displayDate } from '../../search/types/search';
import { useCreateListing } from '../hooks/useCreateListing';
import { ListingImagePreview } from '../components/ListingImageInput';
import { navigationRef } from '../../../navigation/navigationRef';
import { useMyListingsTabs } from '../../listings/store/myListingsStore';
import { useAuthStore } from '../../../store/authStore';
type Props = NativeStackScreenProps<PostStackParamList, 'ListingReview'>;
export function ListingReviewScreen(props: Props) {
  return props.route?.params?.editListingId ? (
    <EditReview {...props} />
  ) : (
    <CreateReview {...props} />
  );
}
function destination(navigation: Props['navigation'], id: number) {
  navigation.getParent()?.navigate('ListingsStack', {
    screen: 'ListingDetails',
    params: { listingId: String(id), returnTo: 'MyListings' },
  });
}
function CreateReview(props: Props) {
  const create = useCreateListing(useIsFocused(), () => {
    const user = useAuthStore.getState().user;
    if (!user || !navigationRef.isReady()) return;
    useMyListingsTabs.getState().select('user:' + user.id, 'all');
    navigationRef.navigate('AppDrawer', { screen: 'MyListings' });
  });
  return <ReviewContent {...props} create={create} action={create} />;
}
function EditReview(props: Props) {
  const update = useUpdateListing(
    props.route.params?.editListingId,
    useIsFocused(),
    id => {
      props.navigation.reset({ index: 0, routes: [{ name: 'PostListing' }] });
      destination(props.navigation, id);
    },
  );
  return <ReviewContent {...props} action={update} />;
}
function ReviewContent({
  navigation,
  route,
  create: suppliedCreate,
  action,
}: Props & {
  create?: ReturnType<typeof useCreateListing>;
  action:
    | ReturnType<typeof useCreateListing>
    | ReturnType<typeof useUpdateListing>;
}) {
  const editId = route?.params?.editListingId;
  const create = suppliedCreate ?? {
    recovery: undefined,
    held: undefined,
    busy: false,
    retryImage: () => {},
  };
  const draftStore = editId ? useEditListingDraft : useListingDraft;
  const values = draftStore(state => state.values),
    valid = listingDraftSchema.safeParse(values).success;
  return (
    <SafeScreen backgroundColor={colors.white}>
      <ScreenContainer backgroundColor={colors.white}>
        <AppText variant="headingMD" color={colors.navy}>
          Review your draft
        </AppText>
        {valid ? (
          <>
            <AppText>
              {values.type === 'carry' ? 'Carry Parcel' : 'Send Parcel'}
            </AppText>
            <AppText>{values.title}</AppText>
            {!!values.description?.trim() && (
              <AppText>{values.description}</AppText>
            )}
            {!!values.weightPrice?.trim() && (
              <AppText>
                Price per KG: {values.weightPrice} {values.currency}
              </AppText>
            )}
            <AppText>
              {values.category?.name} · {values.currency}
            </AppText>
            <AppText>
              {listingLocationLabel(values.from!)}
              {' \u2192 '}
              {listingLocationLabel(values.to!)}
            </AppText>
            {!!values.fromAddress?.trim() && (
              <AppText>From Address: {values.fromAddress}</AppText>
            )}
            {!!values.toAddress?.trim() && (
              <AppText>To Address: {values.toAddress}</AppText>
            )}
            <AppText>Departure: {displayDate(values.date)}</AppText>
            <AppText>Arrival: {displayDate(values.reachedOn!)}</AppText>
            {!!values.weight.trim() && (
              <AppText>{Number(values.weight)} kg</AppText>
            )}
            {!editId && (
              <AppText>
                Your listing will be Pending approval after creation.
              </AppText>
            )}
          </>
        ) : (
          <AppText>
            Please complete all required listing fields before continuing.
          </AppText>
        )}
        {Object.entries(action.errors).map(([field, messages]) => (
          <AppText key={field} accessibilityRole="alert" color={colors.danger}>
            {field === 'fromPin'
              ? 'From Location Pin'
              : field === 'toPin'
              ? 'To Location Pin'
              : field}
            : {messages.join(' ')}
          </AppText>
        ))}
        {(create.recovery?.image || values.image) && (
          <ListingImagePreview
            uri={
              create.recovery?.imageUrl ??
              create.recovery?.image.uri ??
              values.image!.uri
            }
            saved={!!create.recovery?.imageUrl}
          />
        )}
        {editId && 'imagePhase' in action && action.imagePhase && (
          <AppText accessibilityLiveRegion="polite">
            {action.imagePhase === 'uploading'
              ? 'Uploading image...'
              : action.imagePhase === 'failed'
              ? 'Image upload failed. Your selected image is preserved. Save changes retries only unsaved changes and the image.'
              : action.imagePhase === 'unknown'
              ? 'Image upload outcome is uncertain. Retry is disabled; check the saved listing image.'
              : 'Image uploaded successfully.'}
          </AppText>
        )}
        {!editId && create.recovery && (
          <AppText accessibilityLiveRegion="polite">
            {`Listing ${create.recovery.listing.id} created. `}
            {create.recovery.phase === 'uploading'
              ? 'Uploading image...'
              : create.recovery.phase === 'failed'
              ? 'Image upload failed. Your image is saved for image-only retry.'
              : create.recovery.phase === 'unknown'
              ? 'Image upload outcome is uncertain. Retry is disabled. Check the authoritative listing image before proceeding.'
              : create.recovery.phase === 'uploaded'
              ? 'Image uploaded successfully.'
              : 'Image upload has not started.'}
          </AppText>
        )}
        {create.recovery && create.recovery.phase !== 'uploaded' && (
          <AppButton
            title="Retry image upload"
            loading={create.busy}
            disabled={create.recovery.phase !== 'failed'}
            onPress={create.retryImage}
          />
        )}
        {!editId && create.held === 'confirmed' && !create.recovery && (
          <AppText>
            This listing was already created. Check My Listings for its Pending
            record.
          </AppText>
        )}
        {create.held === 'unknown' && (
          <AppText accessibilityRole="alert">
            Creation is not confirmed. Your draft is saved. Check My Listings
            before creating another listing. This submission will not be
            automatically retried.
          </AppText>
        )}
        <AppButton
          title={editId ? 'Save changes' : 'Create listing'}
          loading={action.busy}
          disabled={!valid || !!action.held}
          onPress={action.submit}
        />
        <AppButton
          title="Edit listing details"
          onPress={() => {
            if (navigation.getState().index > 0) navigation.goBack();
            else
              navigation.replace(
                'PostListing',
                editId ? { editListingId: editId } : undefined,
              );
          }}
        />
      </ScreenContainer>
    </SafeScreen>
  );
}
