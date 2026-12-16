import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Button, Icon } from "design-react-kit";
import {
  ApprovedAgreementProfile,
  ApprovedAgreementState,
  ApprovedAgreementDetail,
  AgreementTerminationAction,
  BothChannels
} from "../../api/generated_backoffice";
import { remoteData } from "../../api/common";
import { getErrorTitle, Severity, useTooltip } from "../../context/tooltip";
import { BadgePill } from "../BadgePill";
import { agreementBadgePill } from "../../utils/badges";
import ConfirmModal from "../ConfirmModal";
import Item from "./Item";

type OperatorDataProps = {
  profile: ApprovedAgreementProfile;
  state: ApprovedAgreementState;
  partnerName: string;
  agreementId: string;
  reloadDetails: () => void;
  agreementStateSince?: ApprovedAgreementDetail["agreementStateSince"];
};

type TerminationModalConfig = {
  title: string;
  body: string;
  successText: string;
  successTitle: string;
};

const {
  SendTerminationReminder,
  StartTerminationInProgress,
  CompleteTermination,
  CancelTerminationInProgress
} = AgreementTerminationAction;

const OperatorData = ({
  profile,
  state,
  partnerName,
  agreementId,
  reloadDetails,
  agreementStateSince
}: OperatorDataProps) => {
  const [openModal, setOpenModal] = useState<AgreementTerminationAction | null>(
    null
  );
  const { triggerTooltip } = useTooltip();

  const {
    name,
    description,
    salesChannel: rawSalesChannel,
    imageUrl,
    lastUpateDate
  } = profile;
  const salesChannel = rawSalesChannel as BothChannels;

  const isApproved = state === ApprovedAgreementState.Approved;
  const isInactive = state === ApprovedAgreementState.Inactive;
  const isTerminationReminderSent =
    state === ApprovedAgreementState.TerminationReminderSent;
  const isTerminationInProgress =
    state === ApprovedAgreementState.TerminationInProgress;
  const isInactiveOrTermination =
    isInactive || isTerminationReminderSent || isTerminationInProgress;
  const showSinceDate = isInactiveOrTermination && !!agreementStateSince;

  const terminationModalConfig = useMemo<
    Record<AgreementTerminationAction, TerminationModalConfig>
  >(
    () => ({
      [SendTerminationReminder]: {
        title: `Vuoi segnalare un richiamo per ${partnerName}?`,
        body: "Il partner potrà continuare ad accedere al portale operatori e tutte le sue opportunità attive rimarranno visibili su IO. Potrai annullare l’operazione in un secondo momento.",
        successText: "L’ente può continuare ad usare il portale.",
        successTitle: "Richiamo segnalato"
      },
      [StartTerminationInProgress]: {
        title: `Vuoi segnalare ${partnerName} come in recesso?`,
        body: "Il partner potrà continuare ad accedere al portale operatori e tutte le sue opportunità attive rimarranno visibili su IO. Potrai annullare l'operazione in un secondo momento.",
        successText: "Hai segnalato il partner come in recesso",
        successTitle: "Fatto!"
      },
      [CompleteTermination]: {
        title: `Vuoi terminare la convenzione per ${partnerName}?`,
        body: "Il partner non potrà più accedere al portale operatori e tutte le opportunità saranno rimosse da IO.",
        successText: "Hai terminato la convenzione del partner.",
        successTitle: "Fatto!"
      },
      [CancelTerminationInProgress]: {
        title: `Vuoi annullare il recesso per ${partnerName}?`,
        body: "L'ente potrà continuare a usare il portale e tutte le sue opportunità attive torneranno visibili su IO.",
        successText: "L'ente può continuare ad usare il portale.",
        successTitle: "Recesso annullato"
      }
    }),
    [partnerName]
  );
  const modalConfig = openModal ? terminationModalConfig[openModal] : null;

  const terminationMutation =
    remoteData.Backoffice.Agreement.manageAgreementTermination.useMutation();

  const mutateTermination = (action: AgreementTerminationAction) => {
    const { successText, successTitle } = terminationModalConfig[action];
    terminationMutation.mutate(
      { agreementId, terminationCommand: { action } },
      {
        onSuccess() {
          setOpenModal(null);
          reloadDetails();
          triggerTooltip({
            severity: Severity.SUCCESS,
            text: successText,
            title: successTitle
          });
        },
        onError(error) {
          triggerTooltip({
            severity: Severity.DANGER,
            text: "Si è verificato un errore.",
            title: getErrorTitle(error)
          });
        }
      }
    );
  };

  const renderTerminationActions = () => {
    if (isApproved || isInactive) {
      return (
        <Button
          color="danger"
          outline
          onClick={() => setOpenModal(SendTerminationReminder)}
        >
          Segnala Richiamo
        </Button>
      );
    }
    if (isTerminationReminderSent) {
      return (
        <Button
          color="danger"
          outline
          onClick={() => setOpenModal(StartTerminationInProgress)}
        >
          Segnala in recesso
        </Button>
      );
    }
    if (isTerminationInProgress) {
      return (
        <>
          <Button
            color="danger"
            outline
            onClick={() => setOpenModal(CompleteTermination)}
          >
            Termina convenzione
          </Button>
          <Button
            color="primary"
            outline
            onClick={() => setOpenModal(CancelTerminationInProgress)}
          >
            <Icon
              icon="it-restore"
              size="sm"
              color="primary"
              padding={false}
              className="me-2"
            />
            Annulla recesso
          </Button>
        </>
      );
    }
    return null;
  };

  return (
    <div>
      <h5 className="mb-7 fw-bold">Profilo</h5>
      {name && <Item label="Nome operatore visualizzato" value={name} />}
      <Item label="Descrizione dell'operatore" value={description} />
      <Item label="Sito web" value={salesChannel.websiteUrl || "-"} />
      {salesChannel.addresses?.map((address, i: number) => {
        const textAddress = `${address}`;
        return (
          <Item
            key={i}
            label={`Indirizzo ${i > 0 ? i + 1 : ""}`}
            value={textAddress}
          />
        );
      })}
      <div className="row mb-5">
        <div className="col-4 text-gray">Immagine operatore</div>
        <div className="col-8">
          {imageUrl ? (
            <img
              width="300"
              height="300"
              src={`${import.meta.env.CGN_IMAGE_BASE_URL}/${imageUrl}`}
              alt="Immagine operatore"
            />
          ) : (
            <span>Nessuna immagine</span>
          )}
        </div>
      </div>
      <Item
        label="Data ultima modifica"
        value={format(new Date(lastUpateDate), "dd/MM/yyyy")}
      />
      <Item
        label="Stato"
        value={
          <div className="d-flex align-items-center gap-2">
            <BadgePill {...agreementBadgePill[state]} />
            {showSinceDate && (
              <span className="fw-semibold">
                dal {format(new Date(agreementStateSince), "dd/MM/yyyy")}
              </span>
            )}
          </div>
        }
      />
      <div className="mt-12 d-flex gap-6">{renderTerminationActions()}</div>
      <ConfirmModal
        isOpen={openModal !== null}
        onClose={() => setOpenModal(null)}
        title={modalConfig?.title ?? ""}
        body={modalConfig?.body ?? ""}
        onConfirm={() => mutateTermination(openModal!)}
        isPending={terminationMutation.isPending}
        cancelLabel="No, torna indietro"
      />
    </div>
  );
};

export default OperatorData;
