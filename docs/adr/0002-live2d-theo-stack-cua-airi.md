# Render Live2D bằng pixi-live2d-display trên PixiJS v6, theo airi

Sân khấu dùng `pixi-live2d-display` (entry `cubism4`) trên các package `@pixi/*` ^6.5.10, cùng bản patch mà airi áp cho thư viện này, thay vì một fork cho PixiJS mới hơn hay gọi thẳng Cubism Web SDK. Lý do: airi đã chứng minh stack này chạy với Cubism Core 5, và code/patch của airi tham khảo được trực tiếp (`references/airi/packages/stage-ui-live2d/package.json`, `references/airi/pnpm-workspace.yaml`, `references/airi/patches/pixi-live2d-display.patch`).

## Consequences

- Dự án bị ghim vào PixiJS v6 cũ; đừng "nâng cấp" Pixi mà không thay thư viện Live2D.
- Cubism Core (proprietary) phải được tải về riêng như airi làm, không commit vào repo.
