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
// under the License.

import { useState, type JSX, type KeyboardEvent } from "react";
import { Box, ButtonBase, Dialog, IconButton, Typography } from "@wso2/oxygen-ui";
import { ArrowLeftIcon, ArrowRightIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import type { SwagStoreProductImage } from "../../api/swagStoreTypes";
import ProductImage from "../../components/ProductImage";
import { loadablePhoto, photoAlt, photoLabel } from "../../util/photos";

/**
 * The product's photos, in view order: one large, with thumbnails to switch between them when there are several.
 * Clicking the large photo opens it in a viewer. A photo that can't be shown (not https, or it failed to load, such
 * as an expired signed URL) is the plain placeholder, with nothing to enlarge.
 */
export default function ProductGallery({ images, name }: { images: readonly SwagStoreProductImage[]; name: string }): JSX.Element {
  const [shown, setShown] = useState(0);
  const [viewing, setViewing] = useState(false);
  // The large photos that failed to load, so going back to one doesn't offer it again.
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const index = Math.max(0, Math.min(shown, images.length - 1));
  const current = images.at(index);
  const url = current?.url ?? null;
  const zoomable = url !== null && loadablePhoto(url) && !failed.has(url);
  const onFail = (bad: string) => setFailed((before) => new Set(before).add(bad));
  const height = { xs: 260, md: 380 };
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {current && zoomable ? (
        <ButtonBase
          onClick={() => setViewing(true)}
          aria-label={`Enlarge photo: ${photoLabel(current.view)}`}
          sx={{ display: "block", width: "100%", borderRadius: 1, cursor: "zoom-in" }}
        >
          <ProductImage
            src={current.url}
            alt={photoAlt(current, name)}
            height={height}
            onFail={onFail}
          />
        </ButtonBase>
      ) : (
        // No photo, or one that can't be shown: the placeholder. A photo that failed isn't tried again.
        <ProductImage src={null} alt={name} height={height} />
      )}
      {images.length > 1 && (
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          {images.map((image, i) => (
            <ButtonBase
              key={image.path}
              onClick={() => setShown(i)}
              aria-label={`Show ${photoLabel(image.view)}`}
              aria-pressed={i === index}
              sx={{
                width: 64,
                borderRadius: 1,
                border: 2,
                borderColor: i === index ? "primary.main" : "transparent",
                overflow: "hidden",
              }}
            >
              <ProductImage src={image.url} alt="" height={56} />
            </ButtonBase>
          ))}
        </Box>
      )}
      {/* Kept while open, so stepping onto a photo that fails doesn't shut the viewer. */}
      {current && (zoomable || viewing) && (
        <PhotoViewer
          open={viewing}
          images={images}
          index={index}
          name={name}
          onShow={setShown}
          onFail={onFail}
          onClose={() => setViewing(false)}
        />
      )}
    </Box>
  );
}

interface PhotoViewerProps {
  readonly open: boolean;
  readonly images: readonly SwagStoreProductImage[];
  readonly index: number;
  readonly name: string;
  readonly onShow: (index: number) => void;
  /** A photo that failed to load here, so the gallery doesn't offer to enlarge it again. */
  readonly onFail: (src: string) => void;
  readonly onClose: () => void;
}

/**
 * One photo as large as the screen allows, scaled to fit. With several photos,
 * the arrow keys and the arrow buttons step through them, wrapping at the ends.
 * The gallery follows, so closing the viewer keeps the last photo shown.
 */
function PhotoViewer({ open, images, index, name, onShow, onFail, onClose }: PhotoViewerProps): JSX.Element {
  const image = images[index];
  const count = images.length;
  const step = (by: number) => onShow((index + by + count) % count);
  const onKeyDown = (e: KeyboardEvent) => {
    if (count < 2 || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
  };
  const arrowSx = {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    bgcolor: "background.paper",
    boxShadow: 2,
    "&:hover": { bgcolor: "background.paper" },
  } as const;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      onKeyDown={onKeyDown}
      maxWidth="lg"
      fullWidth
      aria-labelledby="swag-store-photo-viewer-title"
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, pl: 3, pr: 1, py: 1 }}>
        <Typography id="swag-store-photo-viewer-title" variant="subtitle1" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {`${name} · ${photoLabel(image.view)}${count > 1 ? `, ${index + 1} of ${count}` : ""}`}
        </Typography>
        <IconButton aria-label="Close" onClick={onClose}>
          <XIcon size={20} />
        </IconButton>
      </Box>
      <Box sx={{ position: "relative", px: { xs: 1, sm: 8 }, pb: 2 }}>
        <ProductImage src={image.url} alt={photoAlt(image, name)} height="min(75vh, 900px)" onFail={onFail} />
        {count > 1 && (
          <>
            <IconButton aria-label="Previous photo" onClick={() => step(-1)} sx={{ ...arrowSx, left: 12 }}>
              <ArrowLeftIcon size={22} />
            </IconButton>
            <IconButton aria-label="Next photo" onClick={() => step(1)} sx={{ ...arrowSx, right: 12 }}>
              <ArrowRightIcon size={22} />
            </IconButton>
          </>
        )}
      </Box>
    </Dialog>
  );
}
