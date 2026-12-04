"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_client_meeting_brief.py",
    "tests/test_workflow_steps_complaint_handling.py",
    "tests/test_workflow_steps_credit_analysis.py",
    "tests/test_workflow_steps_customer_onboarding.py",
    "tests/test_workflow_steps_fraud_case_summary.py",
    "tests/test_workflow_steps_loan_application_intake.py",
    "tests/test_workflow_steps_loan_document_verification.py",
    "tests/test_workflow_steps_payment_exception_repair.py",
    "tests/test_workflow_steps_payment_investigation.py",
    "tests/test_workflow_steps_periodic_review.py",
    "tests/test_workflow_steps_regulatory_monitoring.py",
    "tests/test_workflow_steps_sanctions_alert_review.py",
    "tests/test_workflow_steps_third_party_risk_assessment.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_manager_declared_with_no_tools_holds_none",
        "test_a_team_has_a_manager_and_specialists_that_it_calls",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_instructions_file_a_team_names_exists",
        "test_no_team_instructions_file_carries_a_secrecy_wording",
        "test_one_agent_alone_holds_the_operations_that_write",
        "test_the_team_holds_exactly_the_operations_the_folder_needs",
        "test_there_are_agent_folders"
    ],
    "tests/test_extension.py": [
        "test_policy_clauses_the_publications_are_marked_against"
    ],
    "tests/test_operations.py": [
        "test_each_control_test_tests_a_real_clause_of_the_policy"
    ],
    "tests/test_workflow_steps_audit_evidence.py": [
        "test_ae_a_message_without_one_test_id_stops_first",
        "test_ae_a_read_not_given_the_plans_filters_stops_before_the_save",
        "test_ae_a_run_passes_the_checks_of_its_test",
        "test_ae_access_reviews_find_eleven_and_report_the_postponed_review",
        "test_ae_another_test_than_the_one_asked_for_or_an_unknown_plan_item_stops",
        "test_ae_change_control_raises_the_missing_rollback_and_approver_and_leaves_chg_2208_out",
        "test_ae_multi_factor_reports_two_exemptions_without_an_end_date",
        "test_ae_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ae_recovery_tests_mark_card_platform_missing_and_the_overrun_as_an_exception",
        "test_ae_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ae_the_first_step_reads_the_id_in_every_shape",
        "test_ae_the_reply_has_the_shape_the_instructions_set"
    ],
    "tests/test_workflow_steps_collections_call_review.py": [
        "test_ccr_a_call_that_arrives_by_the_event_is_reviewed",
        "test_ccr_a_call_the_customer_never_joined_marks_the_rules_about_him_not_applicable",
        "test_ccr_a_finding_the_code_cannot_see_is_wrong_passes",
        "test_ccr_a_message_without_one_call_id_stops_first",
        "test_ccr_a_reviewed_call_stops_before_the_model",
        "test_ccr_a_rule_whose_text_changed_stops_before_the_model",
        "test_ccr_a_run_passes_the_checks_of_its_test",
        "test_ccr_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_ccr_an_answer_inside_another_object_or_with_end_marks_is_read",
        "test_ccr_another_call_than_the_one_asked_for_stops",
        "test_ccr_code_finds_a_detail_of_the_debt_and_a_debt_told_to_someone_else_by_itself",
        "test_ccr_every_rule_has_its_finding",
        "test_ccr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ccr_the_batch_test_names_no_call_and_stops_first",
        "test_ccr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ccr_the_firm_call_is_inside_the_hours_and_not_a_breach",
        "test_ccr_the_first_step_reads_every_shape_of_input",
        "test_ccr_the_first_step_takes_the_call_from_the_arrivals_message",
        "test_ccr_the_hardship_breach_says_the_options_are_not_offered",
        "test_ccr_the_identity_breach_shows_the_order",
        "test_ccr_the_reply_keeps_the_shape_of_the_instructions"
    ],
    "tests/test_workflow_steps_reconciliation_break.py": [
        "test_rb_a_bank_charge_is_adjusted_with_its_working",
        "test_rb_a_batch_match_names_every_entry_of_the_batch_and_leaves_the_older_batch_out",
        "test_rb_a_break_that_arrives_by_the_event_gets_the_right_proposal",
        "test_rb_a_charge_above_the_rule_limit_is_not_adjusted",
        "test_rb_a_duplicate_reverses_the_later_entry_and_never_the_matched_one",
        "test_rb_a_message_without_one_break_id_stops_first",
        "test_rb_a_resolved_break_and_another_break_than_the_one_asked_for_stop",
        "test_rb_a_rule_read_that_is_not_the_rule_applied_stops_before_the_save",
        "test_rb_a_run_passes_the_checks_of_its_test",
        "test_rb_a_search_not_given_what_was_planned_stops_before_the_save",
        "test_rb_a_second_entry_that_fits_the_match_rule_goes_to_a_person",
        "test_rb_an_item_with_nothing_behind_it_is_referred_with_every_search_and_check",
        "test_rb_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_rb_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_rb_the_first_step_reads_the_id_from_the_desks_message",
        "test_rb_the_first_step_reads_the_id_in_every_shape",
        "test_rb_the_reply_has_the_shape_the_instructions_set"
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
