"""Assets HTTP surface (ASSET-02/05/06).

Owner-scoped CRUD over holdings (`OwnedModelViewSet` — `.for_user()` scoping +
`perform_create(owner=...)` are automatic) plus one append-only `valuations`
@action that adds a dated ValuationSnapshot (D-11). A cross-owner asset id
resolves to 404 (not 403) via `self.get_object()`, on the detail routes AND the
nested valuations write (T-08-tenant).
"""
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.viewsets import OwnedModelViewSet

from .models import Asset, TseInstrument
from .serializers import AssetSerializer, ValuationSnapshotSerializer


class AssetViewSet(OwnedModelViewSet):
    queryset = Asset.objects.all()
    serializer_class = AssetSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["kind"]

    def get_queryset(self):
        # Sanctioned override shape: super() FIRST (owner scoping preserved),
        # then an N+1-free prefetch for the nested valuations + a stable order.
        return super().get_queryset().prefetch_related("valuations").order_by("name")

    @action(detail=True, methods=["post"])
    def valuations(self, request, pk=None):
        """Append a new dated valuation to a manual asset (ASSET-05/D-11).

        `self.get_object()` re-scopes the asset to the requesting owner (a
        cross-owner id -> 404). The snapshot is only ever appended — prior rows
        are immutable, so "update valuation" never rewrites history (Pitfall 2).
        The asset is re-read afterward so the response reflects the new latest
        value (fresh prefetch cache)."""
        asset = self.get_object()  # owner-scoped -> 404 (not 403) for cross-owner
        # IN-01: valuations only belong on MANUAL assets. A currency holding's
        # value is quantity x latest rate (never a snapshot), so appending one
        # would be dead data that pollutes the append-only audit trail.
        if asset.kind != "manual":
            return Response(
                {"detail": "Valuations can only be appended to manual assets."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = ValuationSnapshotSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save(owner=request.user, asset=asset)
        asset = self.get_object()  # refresh the prefetched valuations for the response
        return Response(
            AssetSerializer(asset, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["get"], url_path="tse/resolve")
    def resolve(self, request):
        """Resolve a Persian TSE ticker to its insCode + company name (D-05).

        STRICTLY a LOCAL lookup against the `TseInstrument` index (synced daily
        by the sync_tse_instruments Celery task, 09-05). The request path is
        FETCH-FREE: this method NEVER constructs an external HTTP client / calls
        TSETMC — a synchronous external fetch here would violate D-11 and hang the
        web worker on the 403-prone host (RESEARCH Pitfall 4). A hit returns
        {ins_code, name}; a blank query or a miss returns 400."""
        q = request.query_params.get("q", "").strip()
        if not q:
            return Response(
                {"detail": "Enter a ticker symbol."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Local exact match on the normalized Persian ticker — no network call.
        hit = TseInstrument.objects.filter(ticker_l18=q).first()
        if hit is None:
            return Response(
                {"detail": "No stock found with this ticker."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"ins_code": hit.ins_code, "name": hit.name_l30})
