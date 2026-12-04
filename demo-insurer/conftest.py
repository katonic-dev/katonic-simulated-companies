"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_wording_documents.py",
    "tests/test_workflow_files.py",
    "tests/test_workflow_steps_case_file.py",
    "tests/test_workflow_steps_claims_intake.py",
    "tests/test_workflow_steps_compliance.py",
    "tests/test_workflow_steps_underwriting.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_manager_declared_with_no_tools_holds_none",
        "test_a_record_check_reads_with_an_operation_that_exists_and_names_fields_the_saves_have",
        "test_a_team_has_a_manager_and_specialists_that_it_calls",
        "test_a_test_that_saves_a_draft_reads_it_back",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_check_is_of_a_documented_kind",
        "test_every_instructions_file_a_team_names_exists",
        "test_no_team_instructions_file_carries_a_secrecy_wording",
        "test_one_agent_alone_holds_the_operations_that_write",
        "test_the_format_documents_record_holds",
        "test_the_team_holds_exactly_the_operations_the_folder_needs",
        "test_there_are_agent_folders"
    ],
    "tests/test_workflow_steps.py": [
        "test_a_code_step_takes_a_tool_steps_output_whole",
        "test_a_step_file_uses_the_standard_library_only",
        "test_every_code_step_holds_the_functions_of_the_step_file_unchanged",
        "test_settlement_a_line_the_model_cannot_tell_about_stays_in_and_goes_to_the_adjuster",
        "test_settlement_a_right_answer_passes_and_leads_to_the_figures_of_scenarios",
        "test_settlement_a_wrong_answer_is_refused_and_nothing_is_worked_out_or_saved",
        "test_settlement_code_cannot_tell_a_wrong_judgement_from_a_right_one",
        "test_settlement_no_reply_is_written_when_the_systems_answers_are_not_those_of_the_checked_lines",
        "test_settlement_stops_before_the_model_on_a_declined_claim_a_bad_message_and_a_wording_that_is_not_the_claims",
        "test_settlement_the_answer_is_read_as_text_in_a_fence_or_under_a_key",
        "test_settlement_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_the_readme_names_every_code_step_and_keeps_no_record_of_our_own_runs"
    ],
    "tests/test_workflow_steps_claims_assessment.py": [
        "test_coverage_a_right_reading_passes_and_the_saved_draft_holds_the_position_of_scenarios",
        "test_coverage_a_wrong_reading_is_refused_and_nothing_is_saved",
        "test_coverage_code_cannot_tell_a_wrong_reading_from_a_right_one",
        "test_coverage_no_reply_is_written_when_the_saved_draft_is_not_the_checked_reading",
        "test_coverage_stops_before_the_model_on_a_bad_message_and_on_reads_that_are_not_the_claims",
        "test_coverage_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_leakage_a_calculation_that_is_not_the_claims_or_does_not_agree_with_itself_is_refused_before_the_save",
        "test_leakage_code_does_no_sum_so_a_wrong_calculation_that_agrees_with_itself_is_saved_and_only_the_reply_is_held_back",
        "test_leakage_one_run_saves_the_finding_scenarios_gives_and_writes_the_reply_from_the_systems_figures",
        "test_leakage_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_summary_a_right_answer_passes_and_the_saved_draft_holds_what_scenarios_gives",
        "test_summary_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_summary_code_cannot_see_a_disagreement_the_model_missed",
        "test_summary_stops_before_the_model_on_a_bad_message_and_on_reads_that_are_not_the_claims",
        "test_summary_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives"
    ],
    "tests/test_workflow_steps_fraud_complaints.py": [
        "test_complaint_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_complaint_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_complaint_code_cannot_tell_a_wrong_judgement_from_a_right_one",
        "test_complaint_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_complaint_stops_before_the_model_on_a_closed_complaint_a_bad_message_and_reads_it_cannot_use",
        "test_complaint_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_fraud_a_measurement_that_does_not_hold_together_is_refused_and_nothing_is_saved",
        "test_fraud_code_cannot_tell_a_wrong_measurement_from_a_right_one",
        "test_fraud_no_reply_is_written_when_the_saved_draft_is_not_that_of_the_measurement",
        "test_fraud_stops_before_the_measurement_on_a_claim_that_does_not_wait_and_on_a_bad_message",
        "test_fraud_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_fraud_the_systems_measurement_passes_and_leads_to_the_draft_and_the_reply_of_scenarios"
    ],
    "tests/test_workflow_steps_health.py": [
        "test_invoice_a_check_that_does_not_hold_together_is_refused_and_nothing_is_saved",
        "test_invoice_code_cannot_tell_a_wrong_check_from_a_right_one",
        "test_invoice_lines_under_the_agreed_price_and_a_decision_already_recorded_go_to_a_claims_officer",
        "test_invoice_no_reply_is_written_when_the_saved_draft_is_not_that_of_the_check",
        "test_invoice_stops_on_a_bad_message_and_on_a_read_that_is_not_the_invoice_asked_for",
        "test_invoice_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_invoice_the_systems_check_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_medical_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_medical_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_medical_code_cannot_tell_a_wrong_judgement_from_a_right_one",
        "test_medical_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_medical_stops_before_the_model_and_does_not_use_its_answer_where_the_hold_is_not_medical_necessity",
        "test_medical_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_preauth_a_right_answer_passes_and_leads_to_the_draft_and_the_reply_of_scenarios",
        "test_preauth_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_preauth_code_cannot_tell_a_wrong_judgement_from_a_right_one",
        "test_preauth_stops_before_the_model_and_does_not_use_its_answer_where_no_policy_is_read",
        "test_preauth_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_preauth_the_insurers_own_event_carries_the_id_and_a_wrong_draft_gets_no_reply"
    ],
    "tests/test_workflow_steps_recovery_partners.py": [
        "test_partners_a_read_that_does_not_hold_together_is_refused_before_the_save",
        "test_partners_code_works_nothing_out_so_a_wrong_measure_that_agrees_with_itself_passes",
        "test_partners_one_run_saves_the_review_scenarios_gives_and_writes_the_reply_from_the_systems_measure",
        "test_partners_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_recovery_a_list_that_does_not_hold_together_is_refused_before_the_save",
        "test_recovery_a_period_given_by_its_days_lists_that_period_and_a_list_with_nothing_to_raise_is_saved_as_well",
        "test_recovery_code_does_no_sum_so_a_wrong_list_that_agrees_with_itself_passes",
        "test_recovery_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_recovery_the_gates_stop_the_run_before_the_list_is_built",
        "test_recovery_the_period_with_no_days_saves_the_list_scenarios_gives_and_writes_the_reply_from_the_systems_figures"
    ],
    "tests/test_workflow_steps_servicing_reinsurance.py": [
        "test_bordereaux_a_right_answer_passes_and_leads_to_the_draft_scenarios_gives",
        "test_bordereaux_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_bordereaux_code_cannot_tell_a_wrong_reading_from_a_right_one",
        "test_bordereaux_no_reply_is_written_when_the_saved_draft_is_not_the_one_that_was_checked",
        "test_bordereaux_stops_before_the_model_on_a_bad_message_and_a_read_that_does_not_hold",
        "test_bordereaux_the_answer_is_read_as_text_in_a_fence_or_under_a_key",
        "test_bordereaux_the_code_step_texts_run_end_to_end_and_print_what_the_step_file_gives",
        "test_bordereaux_what_the_system_measures_is_never_the_models_to_change",
        "test_documents_a_read_that_does_not_hold_together_is_refused_and_nothing_is_saved",
        "test_documents_code_does_not_read_the_requesters_words",
        "test_documents_each_certificate_is_saved_as_scenarios_gives_and_shows_only_what_the_policy_holds",
        "test_documents_each_endorsement_is_saved_with_the_template_and_the_premium_the_system_gives",
        "test_documents_no_reply_is_written_when_the_saved_draft_is_not_the_one_that_was_built",
        "test_documents_stop_before_the_save_on_a_bad_message_the_other_kind_of_request_and_an_unknown_request",
        "test_documents_the_code_step_texts_of_both_workflows_run_end_to_end_and_print_what_the_step_file_gives",
        "test_documents_what_the_policy_holds_is_written_and_what_the_record_does_not_give_is_left_out"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
