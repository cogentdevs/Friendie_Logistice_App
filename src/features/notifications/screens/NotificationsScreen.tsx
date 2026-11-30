import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import { DrawerScreenProps } from '@react-navigation/drawer';
import Toast from 'react-native-toast-message';
import { DrawerParamList } from '../../../navigation/navigationTypes';
import { SafeScreen } from '../../../components/layout/SafeScreen';
import { AppText } from '../../../components/ui/AppText';
import { AppButton } from '../../../components/ui/AppButton';
import { Bell } from 'lucide-react-native';
import {
  LoadingPanel,
  RefreshAction,
  ui,
} from '../../deals/components/DealPresentation';
import { NotificationCard } from '../components/NotificationCard';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { EmptyState } from '../../../components/ui/EmptyState';
import { colors } from '../../../theme';
import { useAuthStore } from '../../../store/authStore';
import {
  DealNotification,
  getNotifications,
  markNotificationRead,
  notificationError,
} from '../notificationsService';
import { useNotificationCounts } from '../useNotificationCounts';
export function NotificationsScreen({
  navigation,
}: DrawerScreenProps<DrawerParamList, 'Notifications'>) {
  const owner = useAuthStore(state =>
      state.status === 'authenticated' ? state.user : null,
    ),
    focused = useIsFocused(),
    client = useQueryClient();
  const counts = useNotificationCounts(focused);
  const active = useRef(focused);
  active.current = focused;
  const flight = useRef(false),
    alive = useRef(true);
  const [busy, setBusy] = useState<number>();
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const query = useInfiniteQuery({
    queryKey: ['notifications', owner?.id, 'feed'],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => getNotifications(pageParam, signal),
    enabled: !!owner && focused,
    retry: false,
    refetchOnMount: 'always',
    refetchInterval: focused && owner ? 30000 : false,
    getNextPageParam: page =>
      page.pagination.current_page < page.pagination.last_page
        ? page.pagination.current_page + 1
        : undefined,
  });
  const seen = new Set<number>();
  const items =
    owner && !query.isError
      ? (query.data?.pages.flatMap(page => page.items) ?? []).filter(item => {
          if (!item.visible || seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        })
      : [];
  const open = async (item: DealNotification) => {
    if (flight.current || !owner || !focused) return;
    flight.current = true;
    setBusy(item.id);
    const current = () =>
      alive.current &&
      active.current &&
      useAuthStore.getState().user === owner &&
      useAuthStore.getState().status === 'authenticated';
    try {
      await markNotificationRead(item.id);
      if (!current()) return;
      await client.cancelQueries({ queryKey: ['notifications', owner.id] });
      if (!current()) return;
      await client.invalidateQueries({ queryKey: ['notifications', owner.id] });
      if (current())
        navigation.navigate('DealDetails', { dealId: item.deal_id });
    } catch (error) {
      if (current())
        Toast.show({
          type: 'error',
          text1: 'Notification unavailable',
          text2: notificationError(error),
        });
    } finally {
      flight.current = false;
      if (alive.current) setBusy(undefined);
    }
  };
  return (
    <SafeScreen>
      <ScreenContainer style={styles.content}>
        {!owner ? (
          <EmptyState title="Sign in to view notifications." />
        ) : (
          <>
            {counts.data && !counts.isError && (
              <View style={styles.summary}>
                <Bell size={28} color={colors.primary} />
                <View style={ui.flex}>
                  <AppText variant="button" color={colors.primary}>
                    {counts.data.unread_count} unread
                  </AppText>
                  <AppText variant="bodySmall">
                    {counts.data.pending_task_count} pending tasks
                  </AppText>
                </View>
              </View>
            )}
            {query.isPending && <LoadingPanel label="Loading notifications" />}
            {query.isError && (
              <AppText accessibilityRole="alert" style={styles.state}>
                {notificationError(query.error)}
              </AppText>
            )}
            <View style={ui.toolbar}>
              <AppText variant="bodySmall" style={ui.sectionLabel}>
                Your updates
              </AppText>
              <RefreshAction
                title="Refresh notifications"
                disabled={query.isFetching || busy !== undefined}
                onPress={() => {
                  Promise.all([query.refetch(), counts.refetch()]).then(
                    results => {
                      if (
                        results.some(result => result.isError) &&
                        useAuthStore.getState().user === owner
                      )
                        Toast.show({
                          type: 'error',
                          text1: 'Notifications unavailable',
                        });
                    },
                  );
                }}
              />
            </View>
            {!query.isPending && !query.isError && !items.length && (
              <EmptyState
                title="No notifications."
                message="Your deal updates will appear here."
              />
            )}
            {[
              { title: 'Action needed', pending: true },
              { title: 'Recent updates', pending: false },
            ].map(section => {
              const sectionItems = items.filter(
                item => item.is_pending_task === section.pending,
              );
              return sectionItems.length ? (
                <View key={section.title} style={styles.section}>
                  <AppText variant="caption" style={styles.sectionTitle}>
                    {section.title}
                  </AppText>
                  {sectionItems.map(item => (
                    <NotificationCard
                      key={item.id}
                      item={item}
                      busy={busy === item.id}
                      disabled={busy !== undefined}
                      onPress={() => {
                        open(item).catch(() => {});
                      }}
                    />
                  ))}
                </View>
              ) : null;
            })}
            {query.hasNextPage && (
              <AppButton
                title="Load more notifications"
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
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  state: {
    padding: 24,
    textAlign: 'center',
    backgroundColor: colors.white,
    borderRadius: 16,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    padding: 16,
    gap: 16,
    borderRadius: 16,
    backgroundColor: colors.softPink,
  },
  section: { gap: 12 },
  sectionTitle: {
    color: colors.secondary,
    textTransform: 'uppercase',
    fontWeight: '600',
    letterSpacing: 0.6,
  },
});
