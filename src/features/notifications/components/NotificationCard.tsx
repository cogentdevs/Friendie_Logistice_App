import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Bell, CheckCircle2, Package } from 'lucide-react-native';
import { AppButton } from '../../../components/ui/AppButton';
import { AppText } from '../../../components/ui/AppText';
import { colors } from '../../../theme';
import {
  RouteTimeline,
  StatusPill,
  ui,
} from '../../deals/components/DealPresentation';
import type { DealNotification } from '../notificationsService';

export function NotificationCard({
  item,
  busy,
  disabled,
  onPress,
}: {
  item: DealNotification;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const Icon = item.is_pending_task
    ? Package
    : item.event.includes('completed')
    ? CheckCircle2
    : Bell;
  return (
    <View
      style={[
        ui.card,
        styles.card,
        !item.is_read && styles.unread,
        item.is_pending_task && styles.pending,
      ]}
    >
      <View style={ui.headingRow}>
        <View style={ui.iconTile}>
          <Icon size={23} color={colors.primary} />
        </View>
        <View style={ui.flex}>
          <AppText variant="button" color={colors.navy} style={styles.event}>
            {item.event.replace(/_/g, ' ')}
          </AppText>
          {item.is_pending_task && <StatusPill label="Pending task" />}
        </View>
        {!item.is_read && (
          <View accessibilityLabel="Unread notification" style={styles.dot} />
        )}
      </View>
      <AppText variant="bodySmall" color={colors.navy}>
        {item.summary.parcel_title ?? 'Parcel details unavailable'}
      </AppText>
      <View style={ui.headingRow}>
        <AppText variant="bodySmall">{item.summary.weight_kg} KG</AppText>
        <StatusPill label={item.deal_status} />
        {item.is_read && !item.is_pending_task && (
          <AppText variant="caption">Read</AppText>
        )}
      </View>
      <RouteTimeline route={item.summary.route} />
      <AppText variant="caption">{item.created_at}</AppText>
      <AppButton
        title={'View deal ' + item.deal_id}
        variant="secondary"
        style={ui.outlineButton}
        loading={busy}
        disabled={disabled}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  unread: { borderLeftWidth: 3, borderLeftColor: colors.primary },
  pending: { backgroundColor: colors.palePink },
  event: { textTransform: 'capitalize' },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
});
