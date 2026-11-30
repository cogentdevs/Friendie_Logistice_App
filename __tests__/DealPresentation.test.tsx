import React from 'react';
import Renderer from 'react-test-renderer';
import { AppText } from '../src/components/ui/AppText';
import {
  DeliveryProgress,
  ParcelHeading,
  RouteTimeline,
  SnapshotDetails,
} from '../src/features/deals/components/DealPresentation';
import type { Deal } from '../src/features/deals/dealsService';

const deal: Deal = {
  id: 9,
  sender_listing_id: 11,
  carrier_listing_id: 12,
  sender_user_id: 1,
  carrier_user_id: 2,
  initiated_by: 1,
  requested_kg: 5,
  agreed_kg: 5,
  status: 'confirmed',
  acceptance_expires_at: null,
  capacity: { sender: null, carrier: null },
  allowed_actions: ['pickup'],
};
let tree: Renderer.ReactTestRenderer;
function mount(element: React.ReactElement) {
  Renderer.act(() => {
    tree = Renderer.create(element);
  });
}
afterEach(() => Renderer.act(() => tree?.unmount()));
const text = () =>
  tree.root
    .findAllByType(AppText)
    .map(node => [node.props.children].flat(Infinity).join(''))
    .join('\n');

test('delivery timeline distinguishes confirmed, picked up and completed without invoking actions', () => {
  mount(<DeliveryProgress deal={deal} />);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: 'Confirmed: Reached' })
      .length,
  ).toBeGreaterThan(0);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: 'Picked up: Not reached' })
      .length,
  ).toBeGreaterThan(0);
  Renderer.act(() =>
    tree.update(
      <DeliveryProgress
        deal={{ ...deal, picked_up_at: '2026-11-30T10:00:00Z' }}
      />,
    ),
  );
  expect(
    tree.root.findAllByProps({ accessibilityLabel: 'Picked up: Reached' })
      .length,
  ).toBeGreaterThan(0);
  expect(
    tree.root.findAllByProps({ accessibilityLabel: 'Delivered: Not reached' })
      .length,
  ).toBeGreaterThan(0);
  Renderer.act(() =>
    tree.update(<DeliveryProgress deal={{ ...deal, status: 'completed' }} />),
  );
  expect(
    tree.root.findAllByProps({ accessibilityLabel: 'Delivered: Reached' })
      .length,
  ).toBeGreaterThan(0);
});

test.each(['cancelled', 'rejected', 'expired'] as const)(
  '%s is displayed without implying delivery completion',
  status => {
    mount(<DeliveryProgress deal={{ ...deal, status }} />);
    expect(text()).toContain(status);
    expect(text()).not.toContain('Delivered');
  },
);

test('route keeps long backend names and zero-free unknown fallbacks without private coordinates', () => {
  const longName = 'A long historical city name '.repeat(8).trim();
  mount(
    <RouteTimeline
      route={{ from_country_name: 'Pakistan', from_city_name: longName }}
    />,
  );
  expect(text()).toContain(`From: Pakistan / ${longName}`);
  expect(text()).toContain('To: Country unavailable / City unavailable');
  expect(
    tree.root
      .findAllByType(AppText)
      .every(node => node.props.numberOfLines === undefined),
  ).toBe(true);
});

test('missing snapshots retain honest fallback content and backend deal identity', () => {
  mount(
    <>
      <ParcelHeading deal={deal} />
      <SnapshotDetails deal={deal} />
    </>,
  );
  expect(text()).toContain('Deal #9');
  expect(text()).toContain('Name unavailable');
  expect(text()).toContain('Listing title unavailable');
  expect(text()).toContain('Snapshot weight: Unavailable');
  expect(text()).not.toMatch(/Ali|Karachi|Dubai|\b0 KG\b/);
});
