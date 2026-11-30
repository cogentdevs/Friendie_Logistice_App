import { DealReviewPanel } from '../reviews/components/DealReviewPanel';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { DrawerScreenProps } from '@react-navigation/drawer';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import { SafeScreen } from '../../components/layout/SafeScreen';
import { AppText } from '../../components/ui/AppText';
import { AppButton } from '../../components/ui/AppButton';
import { AppBadge } from '../../components/ui/AppBadge';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { EmptyState } from '../../components/ui/EmptyState';
import { colors } from '../../theme';
import { useAuthStore } from '../../store/authStore';
import { DrawerParamList } from '../../navigation/navigationTypes';
import {
  Deal,
  DealAction,
  actOnDeal,
  getDeal,
  getDeals,
  dealErrorMessage,
  refreshDealData,
  UncertainDealError,
} from './dealsService';
import { ApiError } from '../../types/api';
import { DealContactPanel } from './DealContactPanel';
import {
  DeliveryProgress,
  HistoryCardSummary,
  LoadingPanel,
  ParcelHeading,
  RefreshAction,
  RouteTimeline,
  SnapshotDetails,
  ui,
} from './components/DealPresentation';

export function DealCapacity({
  deal,
  compact = false,
}: {
  deal: Deal;
  compact?: boolean;
}) {
  return (
    <>
      {(['sender', 'carrier'] as const).map(side => (
        <View
          key={side}
          style={[styles.row, compact && detailStyles.capacityRow]}
        >
          <AppText
            variant={compact ? 'bodySmall' : 'body'}
            color={compact ? colors.navy : colors.text}
          >
            {side === 'sender' ? 'Sender' : 'Carrier'}
          </AppText>
          {deal.capacity[side] ? (
            <>
              <AppBadge
                label={
                  deal.capacity[side].available ? 'Available' : 'Not Available'
                }
              />
              <AppText variant={compact ? 'bodySmall' : 'body'}>
                {deal.capacity[side].remaining_kg} KG remaining
              </AppText>
            </>
          ) : (
            <AppText>Capacity unavailable</AppText>
          )}
        </View>
      ))}
    </>
  );
}
function RequestsScreen({
  navigation,
  outgoing,
}: {
  navigation: DrawerScreenProps<DrawerParamList>['navigation'];
  outgoing: boolean;
}) {
  const focused = useIsFocused();
  const user = useAuthStore(state =>
    state.status === 'authenticated' ? state.user : null,
  );
  const query = useInfiniteQuery({
    queryKey: ['deals', user?.id],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => getDeals(pageParam, signal),
    enabled: focused && !!user,
    retry: false,
    getNextPageParam: page =>
      page.pagination.current_page < page.pagination.last_page
        ? page.pagination.current_page + 1
        : undefined,
    refetchOnMount: 'always',
    refetchInterval: focused ? 30000 : false,
  });
  const seen = new Set<number>();
  const items = user
    ? (query.data?.pages.flatMap(page => page.items) ?? []).filter(deal => {
        if (seen.has(deal.id)) return false;
        seen.add(deal.id);
        return (deal.initiated_by === user.id) === outgoing;
      })
    : [];
  const retry = async () => {
    const result = await query.refetch();
    if (result.isError)
      Toast.show({
        type: 'error',
        text1: 'Requests unavailable',
        text2: dealErrorMessage(result.error),
      });
  };
  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={styles.content}>
        {!user ? (
          <AppText>Sign in to view requests.</AppText>
        ) : (
          <>
            <AppButton
              title={outgoing ? 'Incoming Requests' : 'Outgoing Requests'}
              variant="secondary"
              onPress={() =>
                navigation.navigate(
                  outgoing ? 'IncomingRequests' : 'OutgoingRequests',
                )
              }
            />
            {query.isPending && (
              <ActivityIndicator
                accessibilityLabel="Loading requests"
                color={colors.primary}
              />
            )}
            {query.isError && (
              <AppText accessibilityRole="alert">
                {dealErrorMessage(query.error)}
              </AppText>
            )}
            <AppButton
              title="Refresh requests"
              variant="secondary"
              disabled={query.isFetching}
              onPress={() => {
                retry().catch(() => {});
              }}
            />
            {!query.isPending && !query.isError && !items.length && (
              <AppText>
                No {outgoing ? 'outgoing' : 'incoming'} requests in the loaded
                pages.
              </AppText>
            )}
            {items.map(deal => (
              <View key={deal.id} style={styles.card}>
                <AppText variant="headingMD">Request #{deal.id}</AppText>
                <AppBadge label={deal.status} />
                <AppText>{deal.agreed_kg} KG</AppText>
                <DealCapacity deal={deal} />
                {deal.acceptance_expires_at && (
                  <AppText>
                    Acceptance expires: {deal.acceptance_expires_at} UTC
                  </AppText>
                )}
                <AppButton
                  title={`View deal ${deal.id}`}
                  onPress={() =>
                    navigation.navigate('DealDetails', { dealId: deal.id })
                  }
                />
              </View>
            ))}
            {query.hasNextPage && (
              <AppButton
                title="Load more requests"
                loading={query.isFetchingNextPage}
                disabled={query.isFetching}
                onPress={() => {
                  query.fetchNextPage({ cancelRefetch: false }).catch(() => {});
                }}
              />
            )}
          </>
        )}
      </ScrollView>
    </SafeScreen>
  );
}
export function IncomingRequestsScreen(
  props: DrawerScreenProps<DrawerParamList, 'IncomingRequests'>,
) {
  return <RequestsScreen navigation={props.navigation} outgoing={false} />;
}
export function OutgoingRequestsScreen(
  props: DrawerScreenProps<DrawerParamList, 'OutgoingRequests'>,
) {
  return <RequestsScreen navigation={props.navigation} outgoing />;
}
export function DealDetailsScreen({
  route,
}: DrawerScreenProps<DrawerParamList, 'DealDetails'>) {
  const user = useAuthStore(state =>
    state.status === 'authenticated' ? state.user : null,
  );
  // Remount the mutation controller for every account/deal; old responses cannot affect a new one.
  return (
    <DealDetailsContent
      key={`${user?.id ?? 'guest'}:${route.params.dealId}`}
      owner={user}
      dealId={route.params.dealId}
    />
  );
}
function DealDetailsContent({
  owner,
  dealId,
}: {
  owner: ReturnType<typeof useAuthStore.getState>['user'];
  dealId: number;
}) {
  const focused = useIsFocused(),
    client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const active = useRef(focused);
  active.current = focused;
  useEffect(
    () => () => {
      active.current = false;
    },
    [],
  );
  const query = useQuery({
    queryKey: ['deal', owner?.id, dealId],
    queryFn: ({ signal }) => getDeal(dealId, signal),
    enabled: focused && !!owner,
    retry: false,
    staleTime: 0,
    refetchInterval: focused ? 30000 : false,
  });
  const deal = owner && !query.isError ? query.data : undefined;
  const act = async (action: DealAction) => {
    if (flight.current || !deal || !focused) return;
    flight.current = true;
    setBusy(true);
    try {
      const updated = await actOnDeal(deal, action);
      if (useAuthStore.getState().user !== owner || !active.current) return;
      await refreshDealData(client, updated);
      if (useAuthStore.getState().user !== owner || !active.current) return;
      Toast.show({ type: 'success', text1: 'Request updated' });
    } catch (error) {
      if (
        useAuthStore.getState().user !== owner ||
        !active.current ||
        (error instanceof ApiError && error.kind === 'cancelled')
      )
        return;
      Toast.show({
        type: error instanceof UncertainDealError ? 'warning' : 'error',
        text1: 'Check request status',
        text2: dealErrorMessage(error),
      });
      await refreshDealData(client, deal);
      await query.refetch();
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };
  return (
    <SafeScreen>
      <ScreenContainer style={ui.content}>
        {!owner ? (
          <EmptyState title="Sign in to view this deal." />
        ) : (
          <>
            {query.isPending && <LoadingPanel label="Loading deal" />}
            {query.isError && (
              <AppText accessibilityRole="alert" style={ui.state}>
                {dealErrorMessage(query.error)}
              </AppText>
            )}
            <RefreshAction
              title="Refresh deal"
              disabled={query.isFetching || busy}
              onPress={() => {
                query.refetch().then(result => {
                  if (result.isError)
                    Toast.show({
                      type: 'error',
                      text1: 'Deal unavailable',
                      text2: dealErrorMessage(result.error),
                    });
                });
              }}
            />
            {deal && (
              <>
                <View style={ui.hero}>
                  <ParcelHeading deal={deal} />
                  <AppText variant="bodySmall">
                    Agreed: {deal.agreed_kg} KG
                  </AppText>
                </View>
                <View style={ui.card}>
                  <RouteTimeline route={deal.history?.sender.listing.route} />
                </View>
                <DeliveryProgress deal={deal} />
                <View style={ui.card}>
                  <AppText variant="button" color={colors.navy}>
                    Listing capacity
                  </AppText>
                  <DealCapacity deal={deal} compact />
                  <AppText variant="caption">
                    Sender listing #{deal.sender_listing_id}
                  </AppText>
                  <AppText variant="caption">
                    Carrier listing #{deal.carrier_listing_id}
                  </AppText>
                </View>
                <DealReviewPanel
                  key={`review:${owner.id}:${deal.id}`}
                  deal={deal}
                  focused={focused}
                />
                <View style={ui.card}>
                  <DealHistorySummary deal={deal} primaryRouteShown />
                </View>
                <View style={ui.card}>
                  <AppText variant="button" color={colors.navy}>
                    Contact &amp; conversation
                  </AppText>
                  <DealContactPanel
                    key={`${owner.id}:${deal.id}`}
                    deal={deal}
                    focused={focused}
                    outlined
                  />
                </View>
                {deal.acceptance_expires_at && (
                  <AppText variant="bodySmall" style={ui.hero}>
                    Acceptance expires: {deal.acceptance_expires_at} UTC
                  </AppText>
                )}
                {deal.allowed_actions
                  .filter(action => action !== 'cancel' || !deal.picked_up_at)
                  .map(action => (
                    <AppButton
                      key={action}
                      title={
                        action === 'pickup'
                          ? 'Mark as Picked Up'
                          : action === 'complete'
                          ? 'Complete Delivery'
                          : action.charAt(0).toUpperCase() + action.slice(1)
                      }
                      variant={
                        action === 'cancel' || action === 'reject'
                          ? 'secondary'
                          : 'primary'
                      }
                      style={
                        action === 'cancel' || action === 'reject'
                          ? ui.outlineButton
                          : undefined
                      }
                      disabled={busy || query.isFetching}
                      loading={busy}
                      onPress={() => {
                        act(action).catch(() => {});
                      }}
                    />
                  ))}
              </>
            )}
          </>
        )}
      </ScreenContainer>
    </SafeScreen>
  );
}
export function DealHistorySummary({
  deal,
  primaryRouteShown = false,
}: {
  deal: Deal;
  primaryRouteShown?: boolean;
}) {
  return <SnapshotDetails deal={deal} showSenderRoute={!primaryRouteShown} />;
}
export function DealHistoryScreen({
  navigation,
}: DrawerScreenProps<DrawerParamList, 'DealHistory'>) {
  const focused = useIsFocused();
  const owner = useAuthStore(state =>
    state.status === 'authenticated' ? state.user : null,
  );
  const [status, setStatus] = useState<'pending' | 'completed'>('pending');
  const query = useInfiniteQuery({
    queryKey: ['deals', owner?.id, 'history', status],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => getDeals(pageParam, signal, status),
    enabled: focused && !!owner,
    retry: false,
    getNextPageParam: page =>
      page.pagination.current_page < page.pagination.last_page
        ? page.pagination.current_page + 1
        : undefined,
    refetchOnMount: 'always',
    refetchInterval: focused ? 30000 : false,
  });
  const seen = new Set<number>();
  const items =
    owner && !query.isError
      ? (query.data?.pages.flatMap(page => page.items) ?? []).filter(deal => {
          if (seen.has(deal.id)) return false;
          seen.add(deal.id);
          return true;
        })
      : [];
  return (
    <SafeScreen>
      <ScreenContainer style={historyStyles.content}>
        {!owner ? (
          <EmptyState title="Sign in to view history." />
        ) : (
          <>
            <View style={historyStyles.tabs}>
              {(['pending', 'completed'] as const).map(tab => (
                <AppButton
                  key={tab}
                  style={historyStyles.tab}
                  accessibilityValue={{
                    text: status === tab ? 'Selected' : 'Not selected',
                  }}
                  title={tab === 'pending' ? 'Pending' : 'Completed'}
                  variant={status === tab ? 'primary' : 'secondary'}
                  onPress={() => setStatus(tab)}
                />
              ))}
            </View>
            {query.isPending && <LoadingPanel label="Loading history" />}
            {query.isError && (
              <AppText accessibilityRole="alert" style={historyStyles.state}>
                {dealErrorMessage(query.error)}
              </AppText>
            )}
            <View style={ui.toolbar}>
              <AppText variant="bodySmall" style={ui.sectionLabel}>
                {status === 'completed'
                  ? 'Completed deliveries'
                  : 'Pending deliveries'}
              </AppText>
              <RefreshAction
                title="Refresh history"
                disabled={query.isFetching}
                onPress={() => {
                  query.refetch().then(result => {
                    if (
                      result.isError &&
                      useAuthStore.getState().user === owner
                    )
                      Toast.show({
                        type: 'error',
                        text1: 'History unavailable',
                        text2: dealErrorMessage(result.error),
                      });
                  });
                }}
              />
            </View>
            {!query.isPending && !query.isError && !items.length && (
              <EmptyState
                title={`No ${status} deliveries.`}
                message="Your work history will appear here."
              />
            )}
            {items.map(deal => (
              <View key={deal.id} style={historyStyles.card}>
                <ParcelHeading deal={deal} />
                <AppText variant="bodySmall">
                  Agreed: {deal.agreed_kg} KG
                </AppText>
                <View style={historyStyles.summary}>
                  <HistoryCardSummary deal={deal} />
                </View>
                <AppButton
                  title={`View deal ${deal.id}`}
                  variant="secondary"
                  style={ui.outlineButton}
                  onPress={() =>
                    navigation.navigate('DealDetails', { dealId: deal.id })
                  }
                />
              </View>
            ))}
            {query.hasNextPage && (
              <AppButton
                title="Load more history"
                variant="secondary"
                style={ui.outlineButton}
                loading={query.isFetchingNextPage}
                disabled={query.isFetching}
                onPress={() => {
                  query.fetchNextPage({ cancelRefetch: false }).catch(() => {});
                }}
              />
            )}
          </>
        )}
      </ScreenContainer>
    </SafeScreen>
  );
}
const styles = StyleSheet.create({
  content: { padding: 20, gap: 16, paddingBottom: 32 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  row: { gap: 6 },
});

const historyStyles = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  tab: { flexGrow: 1, flexBasis: 120, minWidth: 0 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    minWidth: 0,
  },
  summary: {
    padding: 0,
    gap: 16,
  },
  state: {
    padding: 24,
    textAlign: 'center',
    backgroundColor: colors.white,
    borderRadius: 16,
  },
});

const detailStyles = StyleSheet.create({
  capacityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
});
