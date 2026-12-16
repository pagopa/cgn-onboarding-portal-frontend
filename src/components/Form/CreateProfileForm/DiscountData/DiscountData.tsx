import { useEffect, useMemo } from "react";
import { z } from "zod/v4";
import { useFieldArray } from "@hookform/lenses/rhf";
import { Button } from "design-react-kit";
import PlusCircleIcon from "../../../../assets/icons/plus-circle.svg?react";
import {
  getErrorTitle,
  Severity,
  useTooltip
} from "../../../../context/tooltip";
import CenteredLoading from "../../../CenteredLoading/CenteredLoading";
import DiscountInfo from "../../CreateProfileForm/DiscountData/DiscountInfo";
import { getDiscountTypeChecks } from "../../../../utils/formChecks";
import FormContainer from "../../FormContainer";
import FormSection from "../../FormSection";
import { remoteData } from "../../../../api/common";
import {
  createDiscountMutationOnError,
  discountEmptyInitialValues,
  discountFormValuesToRequest,
  discountToFormValues,
  updateDiscountMutationOnError
} from "../../discountFormUtils";
import { useStandardForm } from "../../../../utils/useStandardForm";
import { discountDataValidationSchema } from "../../ValidationSchemas";
import AsyncButton from "../../../AsyncButton/AsyncButton";
import { selectAgreement } from "../../../../store/agreement/selectors";
import { useCgnSelector } from "../../../../store/hooks";

type Props = {
  isCompleted: boolean;
  handleBack: () => void;
  handleNext: () => void;
  onUpdate: () => void;
};

const DiscountData = ({
  handleBack,
  handleNext,
  onUpdate,
  isCompleted
}: Props) => {
  const agreement = useCgnSelector(selectAgreement);
  const { triggerTooltip } = useTooltip();

  const profileQuery = remoteData.Index.Profile.getProfile.useQuery({
    agreementId: agreement.id
  });
  const profile = profileQuery.data;

  const discountsQuery = remoteData.Index.Discount.getDiscounts.useQuery(
    { agreementId: agreement.id },
    { enabled: isCompleted }
  );

  const { checkStaticCode, checkLanding, checkBucket } =
    getDiscountTypeChecks(profile);

  const createDiscountMutation =
    remoteData.Index.Discount.createDiscount.useMutation({
      onSuccess() {
        remoteData.Index.Discount.getDiscounts.invalidateQueries({});
      },
      onError: createDiscountMutationOnError(triggerTooltip)
    });

  const updateDiscountMutation =
    remoteData.Index.Discount.updateDiscount.useMutation({
      onSuccess() {
        remoteData.Index.Discount.getDiscounts.invalidateQueries({});
      },
      onError: updateDiscountMutationOnError(triggerTooltip)
    });

  const deleteDiscountMutation =
    remoteData.Index.Discount.deleteDiscount.useMutation({
      onSuccess() {
        remoteData.Index.Discount.getDiscounts.invalidateQueries({});
      },
      onError(error) {
        triggerTooltip({
          severity: Severity.DANGER,
          text: "Errore durante l'eliminazione dello sconto",
          title: getErrorTitle(error)
        });
      }
    });

  const initialValues = useMemo(
    () =>
      discountsQuery.data
        ? { discounts: discountsQuery.data.items.map(discountToFormValues) }
        : { discounts: [discountEmptyInitialValues] },
    [discountsQuery.data]
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const form = useStandardForm({
    values: initialValues,
    zodSchema: z.object({
      discounts: z.array(
        discountDataValidationSchema(checkStaticCode, checkLanding, checkBucket)
      )
    })
  });

  const discountsArray = useFieldArray(form.lens.focus("discounts").interop());

  const isPending =
    !profile ||
    profileQuery.isPending ||
    (isCompleted ? discountsQuery.isPending : false);

  if (isPending) {
    return <CenteredLoading />;
  }

  const isMutating =
    form.formState.isSubmitting ||
    createDiscountMutation.isPending ||
    updateDiscountMutation.isPending ||
    deleteDiscountMutation.isPending;

  return (
    <form
      onSubmit={form.handleSubmit(async values => {
        // eslint-disable-next-line functional/no-let
        let triggerOnUpdate = false;
        try {
          for (const vals of values.discounts) {
            const discount = discountFormValuesToRequest(vals);
            if (isCompleted && vals.id) {
              await updateDiscountMutation.mutateAsync({
                agreementId: agreement.id,
                discountId: vals.id,
                discount
              });
              triggerOnUpdate = true;
            } else {
              await createDiscountMutation.mutateAsync({
                agreementId: agreement.id,
                discount
              });
            }
          }
          if (triggerOnUpdate) {
            onUpdate();
          }
          handleNext();
        } catch {
          void 0;
        }
      })}
    >
      {form.lens
        .focus("discounts")
        .map(discountsArray.fields, (discount, itemLens, index, array) => (
          <FormContainer key={index} className={index <= 1 ? "mb-20" : ""}>
            <FormSection
              hasIntroduction
              hasClose={index >= 1}
              handleClose={() => {
                if (index >= 1) {
                  if (isCompleted) {
                    deleteDiscountMutation.mutate({
                      agreementId: agreement.id,
                      discountId: discount.id
                    });
                  }
                  discountsArray.remove(index);
                }
              }}
              title="Dati dell’opportunità"
            >
              <DiscountInfo
                profile={profile}
                formLens={itemLens}
                index={index}
              />
              {array.length - 1 === index && (
                <>
                  <div
                    className="mt-8 cursor-pointer"
                    onClick={() =>
                      discountsArray.append(discountEmptyInitialValues)
                    }
                  >
                    <PlusCircleIcon className="me-2" />
                    <span className="text-base fw-semibold text-blue">
                      {"Aggiungi un'altra opportunità"}
                    </span>
                  </div>
                  <div className="d-flex mt-10 gap-4 flex-wrap">
                    <Button
                      className="px-14"
                      outline
                      color="primary"
                      tag="button"
                      onClick={handleBack}
                    >
                      Indietro
                    </Button>
                    <AsyncButton
                      type="submit"
                      className="px-14"
                      color="primary"
                      isPending={isMutating}
                    >
                      Continua
                    </AsyncButton>
                  </div>
                </>
              )}
            </FormSection>
          </FormContainer>
        ))}
    </form>
  );
};

export default DiscountData;
