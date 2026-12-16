import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getExpandedRowModel,
  createColumnHelper,
  getPaginationRowModel
} from "@tanstack/react-table";
import { Icon } from "design-react-kit";
import { Link } from "react-router-dom";
import { compareAsc, format } from "date-fns";
import { remoteData } from "../../api/common";
import { CREATE_DISCOUNT } from "../../navigation/routes";
import { getErrorTitle, Severity, useTooltip } from "../../context/tooltip";
import { Discount, EntityType } from "../../api/generated";
import TableHeader from "../Table/TableHeader";
import TableBody from "../Table/TableBody";
import { ExpanderCell } from "../ExpanderCell/ExpanderCell";
import {
  selectAgreement,
  selectCanEditAgreement
} from "../../store/agreement/selectors";
import { useCgnSelector } from "../../store/hooks";
import Pager from "../Table/Pager";
import { usePaginationHelpers } from "../../utils/usePaginationHelpers";
import { BadgePill } from "../BadgePill";
import { discountBadgePill } from "../../utils/badges";
import ConfirmModal from "../ConfirmModal";
import PublishModal from "./PublishModal";
import { DeleteModal } from "./DeleteModal";
import DiscountDetailRow from "./DiscountDetailRow";
import UnpublishModal from "./UnpublishModal";
import TestModal from "./TestModal";
import { TestErrorModal } from "./TestErrorModal";

const Discounts = () => {
  const agreement = useCgnSelector(selectAgreement);
  const canCreateDiscount = useCgnSelector(selectCanEditAgreement);
  const [selectedDiscountAction, setSelectedDiscountAction] = useState<{
    action: "publish" | "unpublish" | "test" | "delete";
    discountId: string;
  }>();
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 20
  });

  const closeActionModal = () => setSelectedDiscountAction(undefined);
  const publishModal = selectedDiscountAction?.action === "publish";
  const unpublishModal = selectedDiscountAction?.action === "unpublish";
  const testModal = selectedDiscountAction?.action === "test";
  const deleteModal = selectedDiscountAction?.action === "delete";

  const { triggerTooltip } = useTooltip();

  const throwErrorTooltip = useCallback(
    (text: string, error: unknown) => {
      triggerTooltip({
        severity: Severity.DANGER,
        text,
        title: getErrorTitle(error)
      });
    },
    [triggerTooltip]
  );

  const profileQuery = remoteData.Index.Profile.getProfile.useQuery({
    agreementId: agreement.id
  });
  const profile = profileQuery.data;

  const {
    isPending,
    error: discountsError,
    data: discountsData
  } = remoteData.Index.Discount.getDiscounts.useQuery({
    agreementId: agreement.id
  });
  useEffect(() => {
    if (discountsError) {
      throwErrorTooltip(
        "Errore nel caricamento delle opportunità",
        discountsError
      );
    }
  }, [discountsError, throwErrorTooltip]);
  const discounts = useMemo(
    () => discountsData?.items ?? [],
    [discountsData?.items]
  );
  const invalidateDiscountsQuery = (
    _: unknown,
    { agreementId }: { agreementId: string }
  ) => {
    remoteData.Index.Discount.getDiscounts.invalidateQueries({
      agreementId
    });
  };

  const deleteDiscountMutation =
    remoteData.Index.Discount.deleteDiscount.useMutation({
      onSuccess: invalidateDiscountsQuery,
      onError(error) {
        throwErrorTooltip("Errore nella cancellazione dell'opportunità", error);
      }
    });
  const deleteDiscount = (discountId: string) => {
    deleteDiscountMutation.mutate({
      agreementId: agreement.id,
      discountId
    });
  };

  const publishDiscountMutation =
    remoteData.Index.Discount.publishDiscount.useMutation({
      onSuccess: invalidateDiscountsQuery,
      onError(error) {
        if (error.status === 409) {
          throwErrorTooltip("Upload codici ancora in corso", error);
        } else if (
          error.response?.data ===
          "CANNOT_PUBLISH_DISCOUNT_FOR_TERMINATION_IN_PROGRESS_AGREEMENT"
        ) {
          setShowTerminationBlockedModal(true);
        } else {
          throwErrorTooltip(
            "Errore durante la pubblicazione dell'opportunità",
            error
          );
        }
      }
    });
  const publishDiscount = (discountId: string) => {
    publishDiscountMutation.mutate({
      agreementId: agreement.id,
      discountId
    });
  };

  const unpublishDiscountMutation =
    remoteData.Index.Discount.unpublishDiscount.useMutation({
      onSuccess: invalidateDiscountsQuery,
      onError(error) {
        if (error.status === 409) {
          throwErrorTooltip("Upload codici ancora in corso", error);
        } else {
          throwErrorTooltip(
            "Errore durante la richiesta di cambio di stato dell'opportunità",
            error
          );
        }
      }
    });

  const unpublishDiscount = (discountId: string) => {
    unpublishDiscountMutation.mutate({
      agreementId: agreement.id,
      discountId
    });
  };

  const [showTestBucketErrorModal, setShowTestBucketErrorModal] =
    useState(false);
  const [showTerminationBlockedModal, setShowTerminationBlockedModal] =
    useState(false);

  const testDiscountMutation =
    remoteData.Index.Discount.testDiscount.useMutation({
      onSuccess: invalidateDiscountsQuery,
      async onError(error) {
        if (
          error.status === 400 &&
          error.response?.data === "CANNOT_PROCEED_WITH_EXPIRED_DISCOUNT"
        ) {
          throwErrorTooltip(
            "Le date di validità dell'opportunità sono scadute. Aggiorna le date e riprova.",
            error
          );
        } else if (
          error.status === 400 &&
          error.response?.data ===
            "CANNOT_PROCEED_WITH_DISCOUNT_WITH_EMPTY_BUCKET"
        ) {
          setShowTestBucketErrorModal(true);
        } else {
          throwErrorTooltip(
            "Errore durante la richiesta di test dell'opportunità",
            error
          );
        }
      }
    });
  const testDiscount = (discountId: string) => {
    testDiscountMutation.mutate({
      agreementId: agreement.id,
      discountId
    });
  };

  const entityType = agreement.entityType;

  const columnHelper = createColumnHelper<Discount>();

  const columns = [
    columnHelper.accessor("name", {
      header: "Nome opportunità",
      sortingFn: "alphanumeric",
      size: 160,
      cell: ({ getValue }) => (
        <div
          style={{
            whiteSpace: "normal",
            textOverflow: "ellipsis",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            maxWidth: "calc(190px - 1.5rem)",
            maxHeight: "calc(56px - 0.5rem)",
            overflow: "hidden",
            wordBreak: "break-all"
          }}
        >
          {getValue()}
        </div>
      )
    }),
    columnHelper.accessor("startDate", {
      header: "Aggiunta il",
      size: 110,
      cell: ({ getValue }) => {
        const v = getValue();
        return <span>{v ? format(new Date(v), "dd/MM/yyyy") : "-"}</span>;
      }
    }),
    columnHelper.accessor("state", {
      header: "Stato",
      enableSorting: false,
      size: 100,
      cell: ({ getValue }) => (
        <span>
          <BadgePill {...discountBadgePill[getValue()]} />
        </span>
      )
    }),
    columnHelper.display({
      id: "visibile",
      header: "Visibile",
      enableSorting: false,
      cell: ({ row }) => <IsVisible discount={row.original} />
    }),
    columnHelper.display({
      id: "expander",
      header: () => null,
      enableSorting: false,
      size: 48,
      cell: ({ row }) => <ExpanderCell row={row} />
    })
  ];

  const pageCount = Math.ceil((discounts.length ?? 0) / pagination.pageSize);
  const tableInstance = useReactTable({
    state: {
      pagination
    },
    columns,
    data: discounts,
    getCoreRowModel: getCoreRowModel(),
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
    getExpandedRowModel: getExpandedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    sortDescFirst: false,
    getSortedRowModel: getSortedRowModel()
  });

  const { canPreviousPage, canNextPage, previousPage, nextPage, gotoPage } =
    usePaginationHelpers(tableInstance);

  const startRowIndex =
    tableInstance.getState().pagination.pageIndex *
      tableInstance.getState().pagination.pageSize +
    1;

  const endRowIndex = Math.min(
    (tableInstance.getState().pagination.pageIndex + 1) *
      tableInstance.getState().pagination.pageSize,
    discounts.length
  );
  const pageArray = Array.from(Array(pageCount).keys());

  const headerGroups = tableInstance.getHeaderGroups();
  const MAX_PUBLISHED_DISCOUNTS = 5;
  const maxPublishedDiscountsReached =
    discounts.filter(discount => discount.state === "published").length >=
    MAX_PUBLISHED_DISCOUNTS;

  return (
    <div>
      <div>
        <PublishModal
          isOpen={publishModal}
          onToggle={closeActionModal}
          isPending={publishDiscountMutation.isPending}
          actionRequest={() => {
            if (selectedDiscountAction) {
              publishDiscount(selectedDiscountAction.discountId);
            }
          }}
        />
        <UnpublishModal
          isOpen={unpublishModal}
          onToggle={closeActionModal}
          isPending={unpublishDiscountMutation.isPending}
          actionRequest={() => {
            if (selectedDiscountAction) {
              unpublishDiscount(selectedDiscountAction.discountId);
            }
          }}
        />
        <TestModal
          isOpen={testModal}
          onToggle={closeActionModal}
          isPending={testDiscountMutation.isPending}
          actionRequest={() => {
            if (selectedDiscountAction) {
              testDiscount(selectedDiscountAction.discountId);
            }
          }}
        />
        <DeleteModal
          isOpen={deleteModal}
          onToggle={closeActionModal}
          isPending={deleteDiscountMutation.isPending}
          actionRequest={() => {
            if (selectedDiscountAction) {
              deleteDiscount(selectedDiscountAction.discountId);
            }
          }}
        />
        <TestErrorModal
          isOpen={showTestBucketErrorModal}
          onClose={() => setShowTestBucketErrorModal(false)}
        />
        <ConfirmModal
          isOpen={showTerminationBlockedModal}
          onClose={() => setShowTerminationBlockedModal(false)}
          title="Impossibile pubblicare l'opportunità"
          body="È in corso la procedura di recesso della convenzione al portale Carta Giovani Nazionale. Per ricevere assistenza, contatta il Dipartimento per le politiche giovanili e il Servizio civile universale."
          onConfirm={() => setShowTerminationBlockedModal(false)}
          confirmLabel="Ho capito"
        />
      </div>
      {(canCreateDiscount || entityType === EntityType.Private) && (
        <>
          <Pager
            canPreviousPage={canPreviousPage}
            canNextPage={canNextPage}
            startRowIndex={startRowIndex}
            endRowIndex={endRowIndex}
            pageIndex={pagination.pageIndex}
            onPreviousPage={previousPage}
            onNextPage={nextPage}
            onGotoPage={gotoPage}
            pageArray={pageArray}
            total={discounts.length}
            isPending={isPending}
          />
          <div className="table-responsive mb-0 mt-2 bg-white table">
            <table className="table w-100 mb-0">
              <TableHeader headerGroups={headerGroups} />
              <tbody>
                {maxPublishedDiscountsReached && (
                  <tr>
                    <td
                      colSpan={tableInstance.getVisibleLeafColumns().length}
                      style={{ padding: "24px 32px" }}
                      className="border-bottom align-middle"
                    >
                      <div
                        style={{
                          borderRadius: "4px",
                          borderLeft: "4px solid #FFCB46",
                          padding: "16px",
                          gap: "16px",
                          boxShadow:
                            "0px 1px 10px 0px #002B551A, 0px 4px 5px 0px #002B550D, 0px 2px 4px -1px #002B551A"
                        }}
                        className="d-flex flex-row align-items-center"
                      >
                        <Icon
                          icon="it-warning-circle"
                          style={{ fill: "#FFCB46" }}
                        />
                        <div style={{ fontSize: "16px", fontWeight: 600 }}>
                          Hai raggiunto il numero massimo di opportunità
                          pubblicate nello stesso momento
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
              <TableBody
                table={tableInstance}
                renderExpanded={row => (
                  <DiscountDetailRow
                    row={row}
                    agreement={agreement}
                    profile={profile}
                    onPublish={() =>
                      setSelectedDiscountAction({
                        action: "publish",
                        discountId: row.original.id
                      })
                    }
                    isPendingPublish={publishDiscountMutation.isPending}
                    isPendingUnpublish={unpublishDiscountMutation.isPending}
                    isPendingTest={testDiscountMutation.isPending}
                    isPendingDelete={deleteDiscountMutation.isPending}
                    onUnpublish={() =>
                      setSelectedDiscountAction({
                        action: "unpublish",
                        discountId: row.original.id
                      })
                    }
                    onDelete={() =>
                      setSelectedDiscountAction({
                        action: "delete",
                        discountId: row.original.id
                      })
                    }
                    onTest={() =>
                      setSelectedDiscountAction({
                        action: "test",
                        discountId: row.original.id
                      })
                    }
                    maxPublishedDiscountsReached={maxPublishedDiscountsReached}
                  />
                )}
              />
            </table>
          </div>
        </>
      )}
      {canCreateDiscount ? (
        <div className="bg-white px-8 pt-10 pb-10 flex align-items-center flex-column">
          {discounts.length === 0 && (
            <div className="text-center text-gray pb-10">
              Non è presente nessuna opportunità.
            </div>
          )}
          <div className="text-center">
            <Link to={CREATE_DISCOUNT} className="btn btn-outline-primary">
              Nuova opportunità
            </Link>
          </div>
        </div>
      ) : (
        (() => {
          switch (entityType) {
            case EntityType.PublicAdministration:
              return (
                <div className="bg-white px-8 pt-10 pb-10 flex d-flex justify-content-center flex-column align-items-center">
                  <p className="text-center m-10">
                    Non è presente nessuna opportunità.
                    <br />
                    Potrai creare nuove opportunità quando la convezione sarà
                    attiva.
                  </p>
                  <a
                    href="https://docs.pagopa.it/carta-giovani-nazionale/richiesta-di-convenzione/dati-delle-agevolazioni"
                    className="btn btn-outline-primary m-8"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Scopri di più
                  </a>
                </div>
              );
          }
        })()
      )}
    </div>
  );
};

export default Discounts;

function IsVisible({ discount }: { discount: Discount }) {
  const today = new Date();
  const isVisible =
    discount.state === "published" &&
    (compareAsc(today, new Date(discount.startDate)) === 1 ||
      compareAsc(today, new Date(discount.startDate)) === 0) &&
    (compareAsc(new Date(discount.endDate), today) === 1 ||
      compareAsc(new Date(discount.endDate), today) === 0);
  if (isVisible) {
    return (
      <span className="d-flex flex-row align-items-center">
        <Icon icon="it-password-visible" size="sm" className="me-1" />
        <span className="text-base fw-normal text-gray">SI</span>
      </span>
    );
  } else {
    return (
      <span className="d-flex flex-row align-items-center">
        <Icon icon="it-password-invisible" size="sm" className="me-1" />
        <span className="text-base fw-normal text-gray">NO</span>
      </span>
    );
  }
}
