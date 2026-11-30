import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  Check,
  MapPin,
  Package,
  RefreshCw,
  UserRound,
} from 'lucide-react-native';
import { AppText } from '../../../components/ui/AppText';
import { colors, shadows } from '../../../theme';
import type { Deal } from '../dealsService';

type Route = {
  from_country_name?: string | null;
  from_city_name?: string | null;
  to_country_name?: string | null;
  to_city_name?: string | null;
  from_country_id?: number | null;
  from_city_id?: number | null;
  to_country_id?: number | null;
  to_city_id?: number | null;
};

export function StatusPill({ label }: { label: string }) {
  const completed = label === 'completed';
  return (
    <View style={[ui.pill, completed && ui.completedPill]}>
      <AppText
        variant="caption"
        color={completed ? colors.successDark : colors.primary}
        style={ui.statusText}
      >
        {label}
      </AppText>
    </View>
  );
}

export function RefreshAction({
  title,
  disabled,
  onPress,
}: {
  title: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.refresh,
        { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
      ]}
    >
      <RefreshCw size={18} color={colors.primary} />
      <AppText variant="bodySmall" color={colors.primary}>
        Refresh
      </AppText>
    </Pressable>
  );
}

export function RouteTimeline({ route }: { route?: Route }) {
  const location = (side: 'from' | 'to') =>
    `${
      route?.[`${side}_country_name`]?.trim() ||
      `Country ${route?.[`${side}_country_id`] ?? 'unavailable'}`
    } / ${
      route?.[`${side}_city_name`]?.trim() ||
      `City ${route?.[`${side}_city_id`] ?? 'unavailable'}`
    }`;
  return (
    <View style={ui.route}>
      <View style={ui.routeRail} accessible={false}>
        <View style={ui.originDot} />
        <View style={ui.routeLine} />
        <MapPin size={17} color={colors.primary} />
      </View>
      <View style={ui.routeText}>
        <AppText variant="bodySmall" color={colors.navy}>
          From: {location('from')}
        </AppText>
        <AppText variant="bodySmall" color={colors.navy}>
          To: {location('to')}
        </AppText>
      </View>
    </View>
  );
}

export function ParcelHeading({ deal }: { deal: Deal }) {
  return (
    <View style={ui.headingRow}>
      <View style={ui.iconTile}>
        <Package size={24} color={colors.primary} />
      </View>
      <View style={ui.flex}>
        <AppText variant="button" color={colors.navy}>
          {deal.history?.sender.listing.title?.trim() || 'Parcel delivery'}
        </AppText>
        <AppText variant="caption">Deal #{deal.id}</AppText>
      </View>
      <StatusPill label={deal.status} />
    </View>
  );
}

export function DeliveryProgress({ deal }: { deal: Deal }) {
  const stages = [
    'Requested',
    'Accepted',
    'Confirmed',
    'Picked up',
    'Delivered',
  ];
  const position =
    deal.status === 'completed'
      ? 4
      : deal.status === 'confirmed'
      ? deal.picked_up_at
        ? 3
        : 2
      : deal.status === 'accepted'
      ? 1
      : 0;
  const stopped = ['rejected', 'cancelled', 'expired'].includes(deal.status);
  return (
    <View style={ui.card}>
      <AppText variant="button" color={colors.navy}>
        Delivery progress
      </AppText>
      {stopped ? (
        <StatusPill label={deal.status} />
      ) : (
        <View style={ui.progress}>
          {stages.map((label, index) => (
            <View
              key={label}
              style={ui.stage}
              accessible
              accessibilityLabel={`${label}: ${
                index <= position ? 'Reached' : 'Not reached'
              }`}
            >
              <View style={[ui.step, index <= position && ui.stepReached]}>
                {index <= position && <Check size={13} color={colors.white} />}
              </View>
              <AppText
                variant="caption"
                color={index <= position ? colors.navy : colors.text}
                style={ui.stageLabel}
              >
                {label}
              </AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function SnapshotDetails({
  deal,
  showSenderRoute = true,
}: {
  deal: Deal;
  showSenderRoute?: boolean;
}) {
  return (
    <>
      {(['sender', 'carrier'] as const).map(side => {
        const snapshot = deal.history?.[side];
        return (
          <View key={side} style={ui.snapshot}>
            <View style={ui.headingRow}>
              <View style={ui.personIcon}>
                <UserRound size={18} color={colors.secondary} />
              </View>
              <View style={ui.flex}>
                <AppText
                  variant="bodySmall"
                  color={colors.navy}
                  style={ui.bold}
                >
                  {side === 'sender' ? 'Sender' : 'Carrier'}:{' '}
                  {snapshot?.user.display_name ?? 'Name unavailable'}
                </AppText>
                <AppText variant="caption">
                  #
                  {side === 'sender'
                    ? deal.sender_user_id
                    : deal.carrier_user_id}
                </AppText>
              </View>
            </View>
            <AppText variant="bodySmall">
              {snapshot?.listing.title ?? 'Listing title unavailable'}
            </AppText>
            <AppText variant="caption">
              Snapshot weight:{' '}
              {snapshot?.listing.weight_kg == null
                ? 'Unavailable'
                : `${snapshot.listing.weight_kg} KG`}
            </AppText>
            {(side !== 'sender' || showSenderRoute) && (
              <RouteTimeline route={snapshot?.listing.route} />
            )}
          </View>
        );
      })}
      <View style={ui.timestamps}>
        {(
          [
            'created_at',
            'accepted_at',
            'confirmed_at',
            'picked_up_at',
            'completed_at',
          ] as const
        ).map(field =>
          deal[field] ? (
            <AppText key={field} variant="caption">
              {field.replace(/_/g, ' ')}: {deal[field]}
            </AppText>
          ) : null,
        )}
      </View>
    </>
  );
}

export function HistoryCardSummary({ deal }: { deal: Deal }) {
  return (
    <>
      <RouteTimeline route={deal.history?.sender.listing.route} />
      <View style={ui.snapshot}>
        {(['sender', 'carrier'] as const).map(side => (
          <View key={side} style={ui.headingRow}>
            <UserRound size={15} color={colors.secondary} />
            <AppText variant="caption" style={ui.participantText}>
              {side === 'sender' ? 'Sender' : 'Carrier'}:{' '}
              {deal.history?.[side].user.display_name?.trim() ||
                'Name unavailable'}
            </AppText>
          </View>
        ))}
      </View>
      {deal.completed_at ? (
        <AppText variant="caption">Completed: {deal.completed_at}</AppText>
      ) : deal.created_at ? (
        <AppText variant="caption">Created: {deal.created_at}</AppText>
      ) : null}
    </>
  );
}

export function LoadingPanel({ label }: { label: string }) {
  return (
    <View style={ui.state}>
      <ActivityIndicator color={colors.primary} accessibilityLabel={label} />
      <AppText variant="bodySmall">{label}</AppText>
    </View>
  );
}

export const ui = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  card: {
    ...shadows.card,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    gap: 14,
    minWidth: 0,
  },
  hero: {
    backgroundColor: colors.softPink,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  flex: { flex: 1, minWidth: 100, gap: 4 },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.softPink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    maxWidth: '100%',
    borderRadius: 8,
    backgroundColor: colors.softPink,
    paddingHorizontal: 9,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  completedPill: { backgroundColor: colors.successSoft },
  statusText: { fontWeight: '600', textTransform: 'capitalize', flexShrink: 1 },
  refresh: {
    minHeight: 44,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionLabel: { flexShrink: 1, fontWeight: '600', color: colors.navy },
  route: { flexDirection: 'row', gap: 12, minWidth: 0 },
  routeRail: { width: 18, alignItems: 'center', paddingTop: 4 },
  originDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderColor: colors.primary,
    borderWidth: 2,
  },
  routeLine: {
    width: 1,
    backgroundColor: colors.border,
    flex: 1,
    minHeight: 12,
    marginVertical: 4,
  },
  routeText: { flex: 1, minWidth: 0, gap: 12 },
  progress: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stage: { flexGrow: 1, flexBasis: 58, alignItems: 'center', gap: 8 },
  step: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderColor: colors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepReached: { backgroundColor: colors.primary, borderColor: colors.primary },
  stageLabel: { textAlign: 'center' },
  snapshot: {
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  personIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.lightGrey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bold: { fontWeight: '600' },
  participantText: { flex: 1, minWidth: 0 },
  timestamps: { gap: 6 },
  outlineButton: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  state: {
    padding: 24,
    backgroundColor: colors.white,
    borderRadius: 16,
    alignItems: 'center',
    gap: 12,
  },
});
