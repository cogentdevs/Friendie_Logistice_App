import React from 'react';
import Renderer from 'react-test-renderer';
import { Image } from 'react-native';
import { ListingCard } from '../src/features/listings/components/ListingCard';
import {
  normalizePublicListing,
  publicListingSchema,
} from '../src/features/listings/services/publicListingsService';
import { getHome } from '../src/features/home/services/homeApiService';
import { homeListing } from '../test/fixtures/home';
import { apiClient } from '../src/services/api/apiClient';
import { useAuthStore } from '../src/store/authStore';
import {
  isHomeListingQuery,
  isPublicHomeQuery,
} from '../src/services/api/publicHomeCache';
let tree: Renderer.ReactTestRenderer;
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  jest.restoreAllMocks();
  useAuthStore.getState().clear();
});
const card = (url: string | null) => (
  <ListingCard
    item={normalizePublicListing(
      publicListingSchema.parse({ ...homeListing, image_url: url }),
    )}
    showSummary
    saved={false}
    saving={false}
    onOpen={jest.fn()}
    onSave={jest.fn()}
  />
);
const covers = () =>
  tree.root
    .findAllByType(Image)
    .filter(image => image.props.style?.aspectRatio === 2);
test('Home response preserves the actual backend cover URL', async () => {
  useAuthStore.getState().clear();
  jest.spyOn(apiClient, 'get').mockResolvedValue({
    status: 200,
    data: {
      success: true,
      message: 'Home',
      data: {
        categories: [],
        featured_listings: [],
        latest_listings: [homeListing],
      },
    },
  });
  const home = await getHome();
  expect(home.latest[0].coverImageUrl).toBe(homeListing.image_url);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <ListingCard
        item={home.latest[0]}
        showSummary
        saved={false}
        saving={false}
        onOpen={jest.fn()}
        onSave={jest.fn()}
      />,
    );
  });
  expect(covers()[0].props.source).toEqual({ uri: homeListing.image_url });
});
test('a failed old URL cannot permanently hide a replacement image', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(card('https://media.example.test/old.jpg'));
  });
  const oldError = covers()[0].props.onError;
  await Renderer.act(async () => oldError());
  expect(covers()).toHaveLength(0);
  await Renderer.act(async () =>
    tree.update(card('https://media.example.test/new.jpg')),
  );
  expect(covers()[0].props.source.uri).toBe(
    'https://media.example.test/new.jpg',
  );
  await Renderer.act(async () => oldError());
  expect(covers()).toHaveLength(1);
});
test('missing URL uses fallback and can later display a backend image', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(card(null));
  });
  expect(covers()).toHaveLength(0);
  await Renderer.act(async () =>
    tree.update(card('https://media.example.test/saved.jpg')),
  );
  expect(covers()).toHaveLength(1);
});
test('image refresh includes current account Home while logout-safe public classifier stays strict', () => {
  const publicKey = { queryKey: ['home', 'latest', 'api'] };
  const accountKey = { queryKey: ['home', 'latest', 'api', 'user:8:2'] };
  expect(isHomeListingQuery(publicKey, 8)).toBe(true);
  expect(isHomeListingQuery(accountKey, 8)).toBe(true);
  expect(isPublicHomeQuery(accountKey)).toBe(false);
  expect(
    isHomeListingQuery({ queryKey: ['home', 'latest', 'api', 'user:9:2'] }, 8),
  ).toBe(false);
  expect(isHomeListingQuery({ queryKey: ['home', 'unread', 8] }, 8)).toBe(
    false,
  );
});
