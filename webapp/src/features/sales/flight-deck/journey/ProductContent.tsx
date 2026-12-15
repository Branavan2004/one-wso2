// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations

import { Alert, Box, Button, Card, CardActionArea, Chip, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import type { UseInfiniteQueryResult, InfiniteData } from "@tanstack/react-query";
import type { ProductContentPage } from "./journeyTypes";

/** Everything in the Library that belongs to a product: the other half of the switch beside its sales journey. */
export default function ProductContent({ query, name, canAssign }: { query: UseInfiniteQueryResult<InfiniteData<ProductContentPage>, Error>; name: string; canAssign: boolean }) {
  const items = (query.data?.pages ?? []).flatMap((p) => p.items);

  if (query.isPending) {
    return <Box aria-busy="true" aria-label="Loading content" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>{[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" height={120} />)}</Box>;
  }
  if (query.isError) {
    return <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void query.refetch()}>Retry</Button>}>Couldn&apos;t load this product&apos;s content.</Alert>;
  }
  if (items.length === 0) {
    return (
      <Alert severity="info">
        Nothing in the Library is assigned to {name} yet.
        {canAssign ? " Assign a product to an item when you edit it in the Library, and it shows up here." : ""}
      </Alert>
    );
  }
  return (
    <Stack spacing={2}>
      <Box role="list" aria-label={`${name} content`} sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
        {items.map((item) => (
          <Box key={item.contentId} role="listitem">
            <Card variant="outlined" sx={{ height: "100%" }}>
              <CardActionArea component="a" href={item.contentLink || undefined} target="_blank" rel="noopener noreferrer" aria-label={`${item.name} (opens in a new tab)`} sx={{ height: "100%", p: 2 }}>
                <Typography sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{item.name}</Typography>
                <Stack direction="row" sx={{ mt: 1, flexWrap: "wrap", gap: 0.5 }}>
                  <Chip size="small" label={item.contentType} />
                  {item.tags.slice(0, 3).map((t) => <Chip key={t} size="small" variant="outlined" label={t} />)}
                </Stack>
              </CardActionArea>
            </Card>
          </Box>
        ))}
      </Box>
      {query.hasNextPage && <Box><Button variant="outlined" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{query.isFetchingNextPage ? "Loading…" : "Show more"}</Button></Box>}
    </Stack>
  );
}
